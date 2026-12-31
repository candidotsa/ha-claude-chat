// Attachments (photos, PDFs, text files) sent with a chat message.
// Stored in /data/attachments as <id>.bin + <id>.json, with the owner's user id.
// Created by AI (Claude) for the ha-claude-chat project.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ATTACHMENTS_DIR, log } from './config.mjs';

const ID_RE = /^[a-f0-9]{32}$/;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|ya?ml|log|xml|html?|ini|conf|cfg|toml|js|mjs|py|sh|sql)$/i;

// Anthropic limits: images up to 5 MB, PDFs up to 32 MB; text kept small on purpose.
export const LIMITS = { image: 5 * 1024 * 1024, pdf: 20 * 1024 * 1024, text: 512 * 1024 };
export const MAX_UPLOAD = LIMITS.pdf;

export function kindOf(type, name) {
  const t = String(type || '').toLowerCase().split(';')[0].trim();
  if (IMAGE_TYPES.has(t)) return 'image';
  if (t === 'application/pdf' || /\.pdf$/i.test(name || '')) return 'pdf';
  if (t.startsWith('text/') || /^application\/(json|xml|x-yaml|yaml|csv|x-sh|javascript)$/.test(t) || TEXT_EXT.test(name || '')) return 'text';
  return null;
}

function files(id) {
  if (!ID_RE.test(String(id))) throw new Error('invalid attachment id');
  return { bin: path.join(ATTACHMENTS_DIR, `${id}.bin`), meta: path.join(ATTACHMENTS_DIR, `${id}.json`) };
}

function cleanName(name) {
  const n = String(name || 'file').replace(/[\\/\0\r\n]+/g, '_').trim().slice(0, 120);
  return n || 'file';
}

/** Metadata saved by version 0.5 used Portuguese field names. */
export function normalizeMeta(m) {
  if (!m || typeof m !== 'object') return m;
  const out = { ...m };
  for (const [now, old] of [['name', 'nome'], ['type', 'tipo'], ['size', 'tamanho'], ['used', 'usado']]) {
    if (out[now] === undefined && out[old] !== undefined) out[now] = out[old];
    delete out[old];
  }
  return out;
}

/** Saves an upload. Returns { meta } or { error: 'unsupported' | 'too_big' | 'empty' }. */
export function saveAttachment({ buf, name: rawName, type: rawType, owner }) {
  const name = cleanName(rawName);
  const kind = kindOf(rawType, name);
  if (!kind) return { error: 'unsupported' };
  if (!buf || !buf.length) return { error: 'empty' };
  if (buf.length > LIMITS[kind]) return { error: 'too_big' };
  let type = String(rawType || '').toLowerCase().split(';')[0].trim();
  if (kind === 'pdf') type = 'application/pdf';
  if (kind === 'text') type = 'text/plain';
  const meta = {
    id: crypto.randomBytes(16).toString('hex'),
    name,
    type,
    kind,
    size: buf.length,
    owner: owner || null,
    created: Date.now(),
    used: false,
  };
  fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true });
  const f = files(meta.id);
  fs.writeFileSync(f.bin, buf);
  fs.writeFileSync(f.meta, JSON.stringify(meta));
  return { meta };
}

export function getAttachment(id) {
  try {
    return normalizeMeta(JSON.parse(fs.readFileSync(files(id).meta, 'utf8')));
  } catch {
    return null;
  }
}

export function readAttachment(id) {
  return fs.readFileSync(files(id).bin);
}

export function markUsed(id) {
  const meta = getAttachment(id);
  if (!meta || meta.used) return;
  meta.used = true;
  fs.writeFileSync(files(id).meta, JSON.stringify(meta));
}

export function deleteAttachment(id) {
  try {
    const f = files(id);
    fs.rmSync(f.bin, { force: true });
    fs.rmSync(f.meta, { force: true });
  } catch {
    // ignore
  }
}

/** Public part of the metadata, stored in the conversation. */
export function publicMeta(meta) {
  return { id: meta.id, name: meta.name, type: meta.type, kind: meta.kind, size: meta.size };
}

/** Removes uploads that were never sent with a message (older than maxAgeMs). */
export function cleanupUnused(maxAgeMs = 24 * 3600 * 1000) {
  let names = [];
  try {
    names = fs.readdirSync(ATTACHMENTS_DIR).filter((n) => n.endsWith('.json'));
  } catch {
    return;
  }
  let removed = 0;
  for (const n of names) {
    const meta = getAttachment(n.slice(0, -5));
    if (meta && !meta.used && Date.now() - meta.created > maxAgeMs) {
      deleteAttachment(meta.id);
      removed += 1;
    }
  }
  if (removed) log(`removed ${removed} unused attachment(s)`);
}

/** Content blocks for the Messages API: images, PDFs and text files, then the user's text. */
export function contentBlocks(text, attachments) {
  const blocks = [];
  for (const a of attachments) {
    let buf;
    try {
      buf = readAttachment(a.id);
    } catch {
      continue;
    }
    if (a.kind === 'image') {
      blocks.push({ type: 'image', source: { type: 'base64', media_type: a.type, data: buf.toString('base64') } });
    } else if (a.kind === 'pdf') {
      blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') }, title: a.name });
    } else {
      blocks.push({ type: 'text', text: `<attached_file name="${a.name.replace(/"/g, "'")}">\n${buf.toString('utf8')}\n</attached_file>` });
    }
  }
  blocks.push({ type: 'text', text: text || '(The user sent only the attachments above, without a message.)' });
  return blocks;
}

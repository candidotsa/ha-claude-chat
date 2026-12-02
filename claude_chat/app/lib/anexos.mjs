// Attachments (photos, PDFs, text files) sent with a chat message.
// Stored in /data/anexos as <id>.bin + <id>.json, with the owner's user id.
// Created by AI (Claude) for the ha-claude-chat project.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, log } from './config.mjs';

export const ANEXOS_DIR = path.join(DATA_DIR, 'anexos');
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
  return { bin: path.join(ANEXOS_DIR, `${id}.bin`), meta: path.join(ANEXOS_DIR, `${id}.json`) };
}

function cleanName(name) {
  const n = String(name || 'file').replace(/[\\/\0\r\n]+/g, '_').trim().slice(0, 120);
  return n || 'file';
}

/** Saves an upload. Returns { meta } or { error: 'unsupported' | 'too_big' | 'empty' }. */
export function saveAnexo({ buf, nome, tipo, owner }) {
  const name = cleanName(nome);
  const kind = kindOf(tipo, name);
  if (!kind) return { error: 'unsupported' };
  if (!buf || !buf.length) return { error: 'empty' };
  if (buf.length > LIMITS[kind]) return { error: 'too_big' };
  let type = String(tipo || '').toLowerCase().split(';')[0].trim();
  if (kind === 'pdf') type = 'application/pdf';
  if (kind === 'text') type = 'text/plain';
  const meta = {
    id: crypto.randomBytes(16).toString('hex'),
    nome: name,
    tipo: type,
    kind,
    tamanho: buf.length,
    owner: owner || null,
    created: Date.now(),
    usado: false,
  };
  fs.mkdirSync(ANEXOS_DIR, { recursive: true });
  const f = files(meta.id);
  fs.writeFileSync(f.bin, buf);
  fs.writeFileSync(f.meta, JSON.stringify(meta));
  return { meta };
}

export function getAnexo(id) {
  try {
    return JSON.parse(fs.readFileSync(files(id).meta, 'utf8'));
  } catch {
    return null;
  }
}

export function readAnexo(id) {
  return fs.readFileSync(files(id).bin);
}

export function markUsed(id) {
  const meta = getAnexo(id);
  if (!meta || meta.usado) return;
  meta.usado = true;
  fs.writeFileSync(files(id).meta, JSON.stringify(meta));
}

export function deleteAnexo(id) {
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
  return { id: meta.id, nome: meta.nome, tipo: meta.tipo, kind: meta.kind, tamanho: meta.tamanho };
}

/** Removes uploads that were never sent with a message (older than maxAgeMs). */
export function cleanupUnused(maxAgeMs = 24 * 3600 * 1000) {
  let names = [];
  try {
    names = fs.readdirSync(ANEXOS_DIR).filter((n) => n.endsWith('.json'));
  } catch {
    return;
  }
  let removed = 0;
  for (const n of names) {
    const meta = getAnexo(n.slice(0, -5));
    if (meta && !meta.usado && Date.now() - meta.created > maxAgeMs) {
      deleteAnexo(meta.id);
      removed += 1;
    }
  }
  if (removed) log(`removed ${removed} unused attachment(s)`);
}

/** Content blocks for the Messages API: images, PDFs and text files, then the user's text. */
export function contentBlocks(text, anexos) {
  const blocks = [];
  for (const a of anexos) {
    let buf;
    try {
      buf = readAnexo(a.id);
    } catch {
      continue;
    }
    if (a.kind === 'image') {
      blocks.push({ type: 'image', source: { type: 'base64', media_type: a.tipo, data: buf.toString('base64') } });
    } else if (a.kind === 'pdf') {
      blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') }, title: a.nome });
    } else {
      blocks.push({ type: 'text', text: `<attached_file name="${a.nome.replace(/"/g, "'")}">\n${buf.toString('utf8')}\n</attached_file>` });
    }
  }
  blocks.push({ type: 'text', text: text || '(The user sent only the attachments above, without a message.)' });
  return blocks;
}

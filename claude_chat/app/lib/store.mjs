// Stores conversations in /data/conversas/<id>.json.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CONV_DIR } from './config.mjs';

const ID_RE = /^[a-f0-9-]{36}$/;

export function uid() {
  return crypto.randomUUID();
}

function file(id) {
  if (!ID_RE.test(id)) throw new Error('invalid conversation id');
  return path.join(CONV_DIR, `${id}.json`);
}

export function newConv(model, lang = 'en', owner = null) {
  const now = Date.now();
  return { id: uid(), title: '', created: now, updated: now, model, lang, owner, sessionId: null, items: [] };
}

export function loadConv(id) {
  try {
    return JSON.parse(fs.readFileSync(file(id), 'utf8'));
  } catch {
    return null;
  }
}

export function saveConv(conv) {
  conv.updated = Date.now();
  const f = file(conv.id);
  const tmp = `${f}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(conv));
  fs.renameSync(tmp, f);
}

export function deleteConv(id) {
  try {
    fs.unlinkSync(file(id));
    return true;
  } catch {
    return false;
  }
}

export function listConvs() {
  let names = [];
  try {
    names = fs.readdirSync(CONV_DIR).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  const out = [];
  for (const n of names) {
    try {
      const c = JSON.parse(fs.readFileSync(path.join(CONV_DIR, n), 'utf8'));
      out.push({ id: c.id, title: c.title, updated: c.updated, model: c.model, owner: c.owner || null, origem: c.origem || null });
    } catch {
      // ficheiro estragado: ignora
    }
  }
  return out.sort((a, b) => b.updated - a.updated);
}

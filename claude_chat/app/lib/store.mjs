// Stores conversations in /data/conversations/<id>.json.
// Created by AI (Claude) for the ha-claude-chat project.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CONV_DIR } from './config.mjs';
import { normalizeMeta } from './attachments.mjs';

const ID_RE = /^[a-f0-9-]{36}$/;

export function uid() {
  return crypto.randomUUID();
}

function file(id) {
  if (!ID_RE.test(id)) throw new Error('invalid conversation id');
  return path.join(CONV_DIR, `${id}.json`);
}

// Conversations saved by version 0.5 used Portuguese names for item types and states.
const OLD_TYPES = { texto: 'text', ferramenta: 'tool', aviso: 'notice', erro: 'error' };
const OLD_STATUS = { a_correr: 'running', erro: 'error', recusada: 'declined', interrompida: 'stopped', sem_resultado: 'no_result' };
const OLD_APPROVAL = { pendente: 'pending', permitida: 'allowed', recusada: 'declined' };

function normalizeItem(it) {
  if (!it || typeof it !== 'object') return it;
  if (OLD_TYPES[it.type]) it.type = OLD_TYPES[it.type];
  if (it.anexos !== undefined) {
    if (it.attachments === undefined) it.attachments = it.anexos;
    delete it.anexos;
  }
  if (Array.isArray(it.attachments)) it.attachments = it.attachments.map(normalizeMeta);
  if (it.origem !== undefined) {
    if (it.origin === undefined) it.origin = it.origem;
    delete it.origem;
  }
  if (it.aprovacao !== undefined) {
    if (it.approval === undefined) it.approval = OLD_APPROVAL[it.aprovacao] || it.aprovacao;
    delete it.aprovacao;
  }
  if (OLD_STATUS[it.status]) it.status = OLD_STATUS[it.status];
  return it;
}

export function normalizeConv(conv) {
  if (!conv || typeof conv !== 'object') return conv;
  if (conv.origem !== undefined) {
    if (conv.origin === undefined) conv.origin = conv.origem;
    delete conv.origem;
  }
  if (Array.isArray(conv.items)) conv.items.forEach(normalizeItem);
  return conv;
}

export function newConv(model, lang = 'en', owner = null) {
  const now = Date.now();
  return { id: uid(), title: '', created: now, updated: now, model, lang, owner, sessionId: null, items: [] };
}

export function loadConv(id) {
  try {
    return normalizeConv(JSON.parse(fs.readFileSync(file(id), 'utf8')));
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
      out.push({ id: c.id, title: c.title, updated: c.updated, model: c.model, owner: c.owner || null, origin: c.origin || c.origem || null });
    } catch {
      // damaged file: skip it
    }
  }
  return out.sort((a, b) => b.updated - a.updated);
}

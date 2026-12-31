// Claude Chat for Home Assistant — options and paths.
// Created by AI (Claude) for the ha-claude-chat project.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const VERSION = '0.6.0';

// /data is the app's persistent folder; /config is the app's folder in /addon_configs
// (visible in the File editor and over Samba), where the instructions file lives.
export const DATA_DIR = process.env.DATA_DIR || '/data';
export const CONFIG_DIR = process.env.CONFIG_DIR || '/config';
export const CONV_DIR = path.join(DATA_DIR, 'conversations');
export const ATTACHMENTS_DIR = path.join(DATA_DIR, 'attachments');
export const INSTR_FILE = path.join(CONFIG_DIR, 'CLAUDE.md');
export const ASSIST_TOKEN_FILE = path.join(DATA_DIR, 'assist_token');
export const PORT = Number(process.env.PORT || 8099);
export const DEV = process.env.DEV === '1';

export const MODELS = ['opus', 'sonnet', 'haiku'];
export const LANGUAGES = ['auto', 'en', 'pt'];

const DEFAULTS = {
  mcp_url: '',
  model: 'sonnet',
  assist_model: 'haiku',
  language: 'auto',
  confirm_changes: true,
  anthropic_api_key: '',
  claude_token: '',
};

// Names of the options up to version 0.5 (they were in Portuguese).
export const OLD_OPTION_NAMES = {
  model: 'modelo',
  assist_model: 'modelo_assist',
  language: 'idioma',
  confirm_changes: 'confirmar_alteracoes',
  claude_token: 'token_claude',
};

// Values brought from the old option names at start-up (see migrateOptions).
let migrated = {};

export function loadOptions() {
  let opts = {};
  try {
    opts = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'options.json'), 'utf8'));
  } catch {
    // Outside HA (development mode) there is no options.json.
  }
  for (const [key, old] of Object.entries(OLD_OPTION_NAMES)) {
    if (opts[key] === undefined && opts[old] !== undefined) opts[key] = opts[old];
  }
  const merged = { ...DEFAULTS, ...opts, ...migrated };
  if (process.env.MCP_URL && !merged.mcp_url) merged.mcp_url = process.env.MCP_URL;
  if (!MODELS.includes(merged.model)) merged.model = 'sonnet';
  if (!MODELS.includes(merged.assist_model)) merged.assist_model = 'haiku';
  if (!LANGUAGES.includes(merged.language)) merged.language = 'auto';
  merged.mcp_url = String(merged.mcp_url || '').trim();
  return merged;
}

/**
 * Version 0.6 renamed the options to English. Home Assistant keeps the values saved under
 * the old names but no longer passes them to the app, so they are copied to the new names
 * through the Supervisor API, once. Until the next restart the copied values are used from memory.
 */
export async function migrateOptions() {
  const token = process.env.SUPERVISOR_TOKEN;
  const base = process.env.SUPERVISOR_URL || 'http://supervisor';
  if (!token) return null;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  try {
    const r = await fetch(`${base}/addons/self/info`, { headers, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const current = (await r.json())?.data?.options || {};
    const found = Object.entries(OLD_OPTION_NAMES).filter(([, old]) => current[old] !== undefined);
    if (!found.length) return null;
    const next = {};
    for (const [k, v] of Object.entries(current)) if (!Object.values(OLD_OPTION_NAMES).includes(k)) next[k] = v;
    const copied = {};
    for (const [key, old] of found) {
      // The new name keeps a value the user already changed; otherwise the old value is used.
      if (next[key] === undefined || next[key] === DEFAULTS[key]) {
        next[key] = current[old];
        copied[key] = current[old];
      }
    }
    // Empty optional secrets are left out, as Home Assistant does.
    if (next.anthropic_api_key === '') delete next.anthropic_api_key;
    if (next.claude_token === '') delete next.claude_token;
    const w = await fetch(`${base}/addons/self/options`, { method: 'POST', headers, body: JSON.stringify({ options: next }), signal: AbortSignal.timeout(10000) });
    if (!w.ok) {
      log(`could not save the options under their new names (HTTP ${w.status}); using the old values for now`);
    }
    migrated = copied;
    return { copied: Object.keys(copied), saved: w.ok };
  } catch (e) {
    log('could not check the options of version 0.5:', e.message);
    return null;
  }
}

/** Moves the folders of version 0.5 (/data/conversas, /data/anexos) to their English names. */
export function migrateData() {
  for (const [old, now] of [[path.join(DATA_DIR, 'conversas'), CONV_DIR], [path.join(DATA_DIR, 'anexos'), ATTACHMENTS_DIR]]) {
    if (!fs.existsSync(old)) continue;
    try {
      if (!fs.existsSync(now)) {
        fs.renameSync(old, now);
      } else {
        for (const n of fs.readdirSync(old)) {
          if (!fs.existsSync(path.join(now, n))) fs.renameSync(path.join(old, n), path.join(now, n));
        }
        fs.rmSync(old, { recursive: true, force: true });
      }
      log(`moved ${old} to ${now}`);
    } catch (e) {
      log(`could not move ${old}:`, e.message);
    }
  }
}

// Token that the Home Assistant "Claude Chat" integration uses to talk to the app.
let assistToken = null;
export function getAssistToken() {
  if (assistToken) return assistToken;
  try {
    assistToken = fs.readFileSync(ASSIST_TOKEN_FILE, 'utf8').trim();
  } catch {
    assistToken = '';
  }
  if (assistToken.length < 32) {
    assistToken = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(ASSIST_TOKEN_FILE, assistToken, { mode: 0o600 });
  }
  return assistToken;
}

export function checkAssistToken(header) {
  const m = /^Bearer\s+(.+)$/i.exec(String(header || '').trim());
  if (!m) return false;
  const a = Buffer.from(m[1].trim());
  const b = Buffer.from(getAssistToken());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function ensureDirs() {
  migrateData();
  for (const d of [DATA_DIR, CONFIG_DIR, CONV_DIR]) fs.mkdirSync(d, { recursive: true });
}

export function log(...args) {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  console.log(`[${ts}]`, ...args);
}

// Claude Chat for Home Assistant — options and paths.
// Created by AI (Claude) for the ha-claude-chat project.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const VERSION = '0.3.0';

// /data é a pasta persistente da app; /config é a pasta da app em /addon_configs
// (visível no File editor e no Samba), onde fica o ficheiro de instruções.
export const DATA_DIR = process.env.DATA_DIR || '/data';
export const CONFIG_DIR = process.env.CONFIG_DIR || '/config';
export const CONV_DIR = path.join(DATA_DIR, 'conversas');
export const INSTR_FILE = path.join(CONFIG_DIR, 'CLAUDE.md');
export const ASSIST_TOKEN_FILE = path.join(DATA_DIR, 'assist_token');
export const PORT = Number(process.env.PORT || 8099);
export const DEV = process.env.DEV === '1';

export const MODELOS = ['opus', 'sonnet', 'haiku'];
export const IDIOMAS = ['auto', 'en', 'pt'];

const DEFAULTS = {
  mcp_url: '',
  modelo: 'sonnet',
  modelo_assist: 'haiku',
  idioma: 'auto',
  confirmar_alteracoes: true,
  anthropic_api_key: '',
  token_claude: '',
};

export function loadOptions() {
  let opts = {};
  try {
    opts = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'options.json'), 'utf8'));
  } catch {
    // Fora do HA (modo de desenvolvimento) não há options.json.
  }
  const merged = { ...DEFAULTS, ...opts };
  if (process.env.MCP_URL && !merged.mcp_url) merged.mcp_url = process.env.MCP_URL;
  if (!MODELOS.includes(merged.modelo)) merged.modelo = 'sonnet';
  if (!MODELOS.includes(merged.modelo_assist)) merged.modelo_assist = 'haiku';
  if (!IDIOMAS.includes(merged.idioma)) merged.idioma = 'auto';
  merged.mcp_url = String(merged.mcp_url || '').trim();
  return merged;
}

// Token que a integração "Claude Chat" do HA usa para falar com a app (Assist).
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
  for (const d of [DATA_DIR, CONFIG_DIR, CONV_DIR]) fs.mkdirSync(d, { recursive: true });
}

export function log(...args) {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  console.log(`[${ts}]`, ...args);
}

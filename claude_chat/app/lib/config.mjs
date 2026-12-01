// Claude Chat para Home Assistant — configuração e caminhos.
// Criado por IA (Claude) para o projeto ha-claude-chat.
import fs from 'node:fs';
import path from 'node:path';

export const VERSION = '0.1.0';

// /data é a pasta persistente da app; /config é a pasta da app em /addon_configs
// (visível no File editor e no Samba), onde fica o ficheiro de instruções.
export const DATA_DIR = process.env.DATA_DIR || '/data';
export const CONFIG_DIR = process.env.CONFIG_DIR || '/config';
export const CONV_DIR = path.join(DATA_DIR, 'conversas');
export const INSTR_FILE = path.join(CONFIG_DIR, 'CLAUDE.md');
export const PORT = Number(process.env.PORT || 8099);
export const DEV = process.env.DEV === '1';

export const MODELOS = ['opus', 'sonnet', 'haiku'];

const DEFAULTS = {
  mcp_url: '',
  modelo: 'sonnet',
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
  merged.mcp_url = String(merged.mcp_url || '').trim();
  return merged;
}

export function ensureDirs() {
  for (const d of [DATA_DIR, CONFIG_DIR, CONV_DIR]) fs.mkdirSync(d, { recursive: true });
}

export function log(...args) {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  console.log(`[${ts}]`, ...args);
}

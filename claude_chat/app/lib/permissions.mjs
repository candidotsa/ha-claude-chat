// Decide que ferramentas correm sozinhas e quais precisam da tua confirmação.
import path from 'node:path';
import { CONFIG_DIR, VERSION, log } from './config.mjs';

export const MCP_NAME = 'ha';
const MCP_PREFIX = `mcp__${MCP_NAME}__`;

// Anotações (readOnlyHint, title) lidas do servidor MCP com tools/list.
const annotations = new Map();
let lastRefresh = 0;
let lastStatus = { ok: false, tools: 0, readOnlyMode: null, error: 'ainda não verificado' };

export function mcpStatus() {
  return { ...lastStatus };
}

// Ferramentas sem efeitos (usadas se o servidor não indicar readOnlyHint).
const READ_PREFIXES = [
  'ha_get_', 'ha_search', 'ha_list_', 'ha_eval_template', 'ha_config_get_',
  'ha_config_list_', 'ha_get_skill_guide',
];
// Ações "de leitura" nas ferramentas mistas (ha_manage_*, etc.).
const READ_ACTION_RE = /^(list|get|status|info|check|search|read|history|logs?|describe|preview|show|validate)(_|$)/i;

const BUILTIN_AUTO = new Set(['WebSearch', 'WebFetch', 'TodoWrite', 'ToolSearch']);
// Ficheiros: só dentro da pasta da app (/config). Fora dela (ex.: /data, onde está a
// sessão da conta Claude) é sempre recusado.
const BUILTIN_FILES = new Set(['Read', 'Glob', 'Grep', 'Edit', 'Write', 'MultiEdit']);

function insideConfig(p) {
  if (typeof p !== 'string' || !p) return false;
  const abs = path.resolve(CONFIG_DIR, p);
  return abs === CONFIG_DIR || abs.startsWith(CONFIG_DIR + path.sep);
}

/** Devolve 'auto', 'ask' ou 'deny'. */
export function classify(toolName, input = {}) {
  if (BUILTIN_AUTO.has(toolName)) return 'auto';
  if (BUILTIN_FILES.has(toolName)) {
    const p = input.file_path || input.path;
    if (!p && (toolName === 'Glob' || toolName === 'Grep')) return 'auto';
    return insideConfig(p) ? 'auto' : 'deny';
  }
  if (toolName.startsWith('mcp__')) {
    if (!toolName.startsWith(MCP_PREFIX)) return 'ask';
    const t = toolName.slice(MCP_PREFIX.length);
    const ann = annotations.get(t);
    if (ann && ann.readOnlyHint === true) return 'auto';
    if (typeof input.action === 'string' && READ_ACTION_RE.test(input.action)) return 'auto';
    if ((!ann || ann.readOnlyHint == null) && READ_PREFIXES.some((p) => t.startsWith(p))) return 'auto';
    return 'ask';
  }
  return 'deny';
}

const NOMES = {
  ha_call_service: 'Executar uma ação no Home Assistant',
  ha_bulk_control: 'Controlar vários dispositivos',
  ha_config_set_automation: 'Criar ou alterar uma automatização',
  ha_config_remove_automation: 'Apagar uma automatização',
  ha_config_set_script: 'Criar ou alterar um script',
  ha_config_remove_script: 'Apagar um script',
  ha_config_set_scene: 'Criar ou alterar uma cena',
  ha_config_remove_scene: 'Apagar uma cena',
  ha_config_set_helper: 'Criar ou alterar um auxiliar',
  ha_config_set_dashboard: 'Alterar um painel',
  ha_config_delete_dashboard: 'Apagar um painel',
  ha_set_entity: 'Alterar uma entidade',
  ha_remove_entity: 'Remover uma entidade',
  ha_set_device: 'Alterar um dispositivo',
  ha_remove_device: 'Remover um dispositivo',
  ha_restart: 'Reiniciar o Home Assistant',
  ha_reload_core: 'Recarregar a configuração',
  ha_manage_app: 'Gerir uma app',
  ha_manage_backup: 'Gerir cópias de segurança',
  ha_manage_updates: 'Gerir atualizações',
  ha_set_integration: 'Alterar uma integração',
};

export function describeTool(toolName) {
  if (toolName.startsWith(MCP_PREFIX)) {
    const t = toolName.slice(MCP_PREFIX.length);
    return NOMES[t] || annotations.get(t)?.title || t;
  }
  const builtins = { Read: 'Ler ficheiro', Edit: 'Editar ficheiro', Write: 'Escrever ficheiro', WebSearch: 'Pesquisar na web', WebFetch: 'Abrir página web', Glob: 'Procurar ficheiros', Grep: 'Procurar texto' };
  return builtins[toolName] || toolName;
}

// --- Cliente MCP mínimo (Streamable HTTP) só para ler a lista de ferramentas ---

function parseBody(text, contentType) {
  if ((contentType || '').includes('text/event-stream')) {
    const out = [];
    for (const line of text.split(/\r?\n/)) {
      if (line.startsWith('data:')) {
        try { out.push(JSON.parse(line.slice(5).trim())); } catch { /* ignora */ }
      }
    }
    return out;
  }
  try { return [JSON.parse(text)]; } catch { return []; }
}

async function rpc(url, session, body) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (session) headers['mcp-session-id'] = session;
  const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const text = await r.text();
  if (!r.ok && r.status !== 202) throw new Error(`HTTP ${r.status}`);
  const msgs = parseBody(text, r.headers.get('content-type'));
  return { session: r.headers.get('mcp-session-id') || session, msg: msgs.find((m) => m && m.id === body.id) };
}

export async function refreshToolAnnotations(url, { force = false } = {}) {
  if (!url) {
    lastStatus = { ok: false, tools: 0, readOnlyMode: null, error: 'URL do MCP não configurado' };
    return lastStatus;
  }
  if (!force && Date.now() - lastRefresh < 10 * 60 * 1000 && lastStatus.ok) return lastStatus;
  try {
    const init = await rpc(url, null, {
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'ha-claude-chat', version: VERSION } },
    });
    const instructions = init.msg?.result?.instructions || '';
    await rpc(url, init.session, { jsonrpc: '2.0', method: 'notifications/initialized' }).catch(() => {});
    annotations.clear();
    let cursor;
    let id = 2;
    do {
      const res = await rpc(url, init.session, { jsonrpc: '2.0', id, method: 'tools/list', params: cursor ? { cursor } : {} });
      id += 1;
      const result = res.msg?.result;
      for (const t of result?.tools || []) {
        annotations.set(t.name, { readOnlyHint: t.annotations?.readOnlyHint, title: t.annotations?.title || t.title });
      }
      cursor = result?.nextCursor;
    } while (cursor && id < 20);
    lastRefresh = Date.now();
    lastStatus = {
      ok: annotations.size > 0,
      tools: annotations.size,
      readOnlyMode: /Read Only Mode/i.test(instructions) && /running in Read Only Mode/i.test(instructions),
      error: annotations.size ? null : 'o servidor não devolveu ferramentas',
    };
  } catch (e) {
    lastStatus = { ok: false, tools: 0, readOnlyMode: null, error: String(e.message || e) };
  }
  log('MCP:', JSON.stringify(lastStatus));
  return lastStatus;
}

// Decides which tools run on their own and which need the user's confirmation.
// Created by AI (Claude) for the ha-claude-chat project.
import path from 'node:path';
import { CONFIG_DIR, VERSION, log } from './config.mjs';

export const MCP_NAME = 'ha';
const MCP_PREFIX = `mcp__${MCP_NAME}__`;

// Annotations (readOnlyHint, title) read from the MCP server with tools/list.
const annotations = new Map();
let lastRefresh = 0;
let lastStatus = { ok: false, tools: 0, readOnlyMode: null, error: 'not checked yet' };

export function mcpStatus() {
  return { ...lastStatus };
}

// Tools without side effects (used when the server gives no readOnlyHint).
const READ_PREFIXES = [
  'ha_get_', 'ha_search', 'ha_list_', 'ha_eval_template', 'ha_config_get_',
  'ha_config_list_', 'ha_get_skill_guide',
];
// "Read" actions of the mixed tools (ha_manage_*, etc.).
const READ_ACTION_RE = /^(list|get|status|info|check|search|read|history|logs?|describe|preview|show|validate)(_|$)/i;

const BUILTIN_AUTO = new Set(['WebSearch', 'WebFetch', 'TodoWrite', 'ToolSearch']);
// Files: only inside the app folder (/config). Anything outside it (e.g. /data,
// where the Claude account session lives) is always refused.
const BUILTIN_FILES = new Set(['Read', 'Glob', 'Grep', 'Edit', 'Write', 'MultiEdit']);

function insideConfig(p) {
  if (typeof p !== 'string' || !p) return false;
  const abs = path.resolve(CONFIG_DIR, p);
  return abs === CONFIG_DIR || abs.startsWith(CONFIG_DIR + path.sep);
}

/** Returns 'auto', 'ask' or 'deny'. */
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

// ---------------- Assist (voice): no confirmation card ----------------
// Through Assist only devices are controlled. Changing configuration, unlocking locks,
// disarming alarms or touching the system stays in the app, where there is confirmation.
const ASSIST_DENY_DOMAINS = new Set([
  'homeassistant', 'hassio', 'backup', 'recorder', 'logger', 'system_log', 'shell_command',
  'python_script', 'pyscript', 'hacs', 'update', 'zha', 'mqtt', 'esphome', 'notify_events',
]);
const ASSIST_DENY_ACTION_RE = /unlock|open|disarm/i;
const ASSIST_SECURITY_DOMAINS = new Set(['lock', 'alarm_control_panel']);

function domainOf(entityId) {
  return String(entityId || '').split('.')[0];
}

// Generic actions of the homeassistant domain that only turn entities on or off.
const ASSIST_HA_GENERIC = new Set(['turn_on', 'turn_off', 'toggle', 'update_entity']);

function serviceAllowed(domain, service) {
  if (domain === 'homeassistant' && ASSIST_HA_GENERIC.has(service)) return true;
  if (!domain || ASSIST_DENY_DOMAINS.has(domain)) return false;
  if (ASSIST_SECURITY_DOMAINS.has(domain) && ASSIST_DENY_ACTION_RE.test(service || '')) return false;
  return true;
}

/** Assist mode: true if the write tool may run without confirmation. */
export function assistAllows(toolName, input = {}) {
  if (!toolName.startsWith(MCP_PREFIX)) return false;
  const t = toolName.slice(MCP_PREFIX.length);
  const noConfig = !input.config && !input.python_transform && !input.take_control_of_blueprint;
  switch (t) {
    case 'ha_call_service':
      if (input.ws_command) return false;
      return serviceAllowed(input.domain, input.service);
    case 'ha_bulk_control': {
      if (input.selector) return serviceAllowed(input.selector.domain, input.action);
      const ops = Array.isArray(input.operations) ? input.operations : [];
      return ops.length > 0 && ops.every((o) => serviceAllowed(domainOf(o.entity_id), o.action));
    }
    case 'ha_config_set_script':
      return noConfig && Boolean(input.run);
    case 'ha_config_set_scene':
      return noConfig && input.activate === true;
    case 'ha_config_set_automation':
      return noConfig && (input.enabled !== undefined || input.run_actions !== undefined);
    case 'ha_set_todo_item':
      return true;
    default:
      return false;
  }
}

// Labels of the confirmation card: [English, Portuguese].
const LABELS = {
  ha_call_service: ['Run an action in Home Assistant', 'Executar uma ação no Home Assistant'],
  ha_bulk_control: ['Control several devices', 'Controlar vários dispositivos'],
  ha_config_set_automation: ['Create or change an automation', 'Criar ou alterar uma automatização'],
  ha_config_remove_automation: ['Delete an automation', 'Apagar uma automatização'],
  ha_config_set_script: ['Create, change or run a script', 'Criar, alterar ou correr um script'],
  ha_config_remove_script: ['Delete a script', 'Apagar um script'],
  ha_config_set_scene: ['Create, change or activate a scene', 'Criar, alterar ou ativar uma cena'],
  ha_config_remove_scene: ['Delete a scene', 'Apagar uma cena'],
  ha_config_set_helper: ['Create or change a helper', 'Criar ou alterar um auxiliar'],
  ha_config_set_dashboard: ['Change a dashboard', 'Alterar um painel'],
  ha_config_delete_dashboard: ['Delete a dashboard', 'Apagar um painel'],
  ha_set_entity: ['Change an entity', 'Alterar uma entidade'],
  ha_remove_entity: ['Remove an entity', 'Remover uma entidade'],
  ha_set_device: ['Change a device', 'Alterar um dispositivo'],
  ha_remove_device: ['Remove a device', 'Remover um dispositivo'],
  ha_restart: ['Restart Home Assistant', 'Reiniciar o Home Assistant'],
  ha_reload_core: ['Reload the configuration', 'Recarregar a configuração'],
  ha_manage_app: ['Manage an app', 'Gerir uma app'],
  ha_manage_backup: ['Manage backups', 'Gerir cópias de segurança'],
  ha_manage_updates: ['Manage updates', 'Gerir atualizações'],
  ha_set_integration: ['Change an integration', 'Alterar uma integração'],
};

export function describeTool(toolName, lang = 'en') {
  const i = /^pt\b/i.test(String(lang)) ? 1 : 0;
  if (toolName.startsWith(MCP_PREFIX)) {
    const tname = toolName.slice(MCP_PREFIX.length);
    return LABELS[tname]?.[i] || annotations.get(tname)?.title || tname;
  }
  const builtins = {
    Read: ['Read file', 'Ler ficheiro'], Edit: ['Edit file', 'Editar ficheiro'], Write: ['Write file', 'Escrever ficheiro'],
    WebSearch: ['Search the web', 'Pesquisar na web'], WebFetch: ['Open web page', 'Abrir página web'],
    Glob: ['Find files', 'Procurar ficheiros'], Grep: ['Search text', 'Procurar texto'], ToolSearch: ['Look up tools', 'Procurar ferramentas'],
  };
  return builtins[toolName]?.[i] || toolName;
}

// --- Minimal MCP client (Streamable HTTP), only to read the list of tools ---

function parseBody(text, contentType) {
  if ((contentType || '').includes('text/event-stream')) {
    const out = [];
    for (const line of text.split(/\r?\n/)) {
      if (line.startsWith('data:')) {
        try { out.push(JSON.parse(line.slice(5).trim())); } catch { /* ignore */ }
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
    lastStatus = { ok: false, tools: 0, readOnlyMode: null, error: 'MCP URL not configured' };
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
      error: annotations.size ? null : 'the server returned no tools',
    };
  } catch (e) {
    lastStatus = { ok: false, tools: 0, readOnlyMode: null, error: String(e.message || e) };
  }
  log('MCP:', JSON.stringify(lastStatus));
  return lastStatus;
}

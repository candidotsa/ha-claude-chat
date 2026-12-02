// Chat engine: runs each request with the Claude Agent SDK, streams the answer to
// the interface and handles confirmations of changes.
// Created by AI (Claude) for the ha-claude-chat project.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_DIR, INSTR_FILE, VERSION, loadOptions, log } from './config.mjs';
import { newConv, loadConv, saveConv, uid } from './store.mjs';
import { MCP_NAME, assistPermite, classify, describeTool, mcpStatus, refreshToolAnnotations } from './permissions.mjs';
import { answerLanguage, resolveLang, t, uiLang } from './i18n.mjs';
import { contentBlocks, markUsed, publicMeta } from './anexos.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

let queryImpl = null;
async function getQuery() {
  if (!queryImpl) {
    if (process.env.MOCK_AGENT === '1') queryImpl = (await import('./mock.mjs')).query;
    else queryImpl = (await import('@anthropic-ai/claude-agent-sdk')).query;
  }
  return queryImpl;
}

const APPROVAL_TIMEOUT_MS = 15 * 60 * 1000;
const RESULT_MAX = 6000;
const ASSIST_TIMEOUT_MS = 100 * 1000;
const FILE_WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit']);

// ---------------- instructions / memory file ----------------

/** Creates CLAUDE.md from the template in the user's language, if it does not exist yet. */
export function ensureInstructions(lang) {
  if (fs.existsSync(INSTR_FILE)) return;
  const name = uiLang(lang) === 'pt' ? 'CLAUDE.pt.md' : 'CLAUDE.en.md';
  try {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'defaults', name), INSTR_FILE);
    log('created', INSTR_FILE, `(${name})`);
  } catch (e) {
    log('could not create the instructions file:', e.message);
  }
}

export function readInstructions() {
  try {
    return fs.readFileSync(INSTR_FILE, 'utf8');
  } catch {
    return '';
  }
}

export function writeInstructions(text) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  const tmp = `${INSTR_FILE}.tmp`;
  fs.writeFileSync(tmp, String(text ?? ''));
  fs.renameSync(tmp, INSTR_FILE);
}

// ---------------- system prompt ----------------

function buildSystemPrompt(opts, modo, lang, user, restrito) {
  const tz = process.env.TZ || 'UTC';
  let now;
  try {
    now = new Date().toLocaleString('en-GB', { timeZone: tz, dateStyle: 'full', timeStyle: 'short' });
  } catch {
    now = new Date().toISOString();
  }
  const st = mcpStatus();
  const ha = opts.mcp_url
    ? [
        'You have access to Home Assistant through the mcp__ha__* tools (ha-mcp server). Use them to look up states, history, automations, scripts and dashboards, and to make changes when the user asks.',
        'Before creating or changing configuration, follow the best practices the server points to (ha_get_skill_guide).',
        st.readOnlyMode
          ? 'Note: the ha-mcp server is in Read Only Mode. You cannot make changes; if the user asks for one, explain that they must turn off "Read Only Mode" in the ha-mcp app.'
          : '',
      ]
    : ['Access to Home Assistant is not configured (the ha-mcp server URL is missing in the app options). If the user asks about their home, explain this.'];
  const instr = readInstructions().trim();
  const lines = [
    'You are Claude, an AI assistant made by Anthropic, running as an app ("Claude Chat") inside the user\'s Home Assistant.',
    `Always answer in ${answerLanguage(lang)}, unless the user writes to you in another language. Be clear and direct. You may use Markdown (lists, bold, tables, code blocks).`,
    `Current date and time: ${now} (${tz}).`,
    user && user.name
      ? `You are talking to ${user.name} (a Home Assistant ${user.admin ? 'administrator' : 'user who is not an administrator'}).`
      : (restrito ? 'The person talking to you was not identified (for example, a voice satellite); treat them as a user who is not an administrator.' : ''),
    '',
    '## Home Assistant',
    ...ha.filter(Boolean),
    'Never make up states or values: look them up. Before large or hard-to-undo changes, say what you are going to do.',
    'Some actions ask the user for confirmation in the interface. If an action is declined, do not insist: ask how they want to proceed.',
    '',
    '## Standing instructions and memory',
    `The file ${INSTR_FILE} holds the instructions and memory the user wants you to always have. Its current content is below.`,
    'When the user asks you to remember, correct or forget something, update that file (read it with Read, then change it with Edit), keeping it organised and short. Never store passwords, tokens or other secrets there.',
    restrito
      ? 'This user is not a Home Assistant administrator: you may look things up and control devices (turn on/off, adjust, run scripts, activate scenes), but you must not change configuration (automations, scripts, scenes, dashboards, helpers, integrations), unlock locks, disarm alarms or edit the instructions file. If asked, explain that only an administrator can do it.'
      : '',
    'You have no access to claude.ai, its projects, or conversations held outside this app.',
    '',
    '<user_instructions>',
    instr || '(empty)',
    '</user_instructions>',
  ];
  if (modo === 'assist') {
    lines.push(
      '',
      '## Assist mode (voice)',
      'This request came through Home Assistant Assist (voice or the HA conversation dialog) and your answer may be read aloud.',
      'Answer in one or two short sentences of plain text: no Markdown, lists, tables, emoji or symbols. Write units out in full words in the answer language (for example "22 degrees", "3 kilowatts").',
      'Be quick: go straight to the right tool (if you do not know the entity_id, find it with ha_search) and do not describe your steps.',
    );
    if (opts.confirmar_alteracoes && !restrito) {
      lines.push('Here you may control devices: turn on/off, adjust, run scripts and activate scenes. Changing configuration (automations, scripts, dashboards, helpers), unlocking locks or disarming alarms is not allowed through Assist: in those cases tell the user to use the Claude Chat app, where they can confirm.');
    }
  }
  return lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}

// ---------------- helpers ----------------

function friendlyError(lang, code, text = '') {
  const s = `${code || ''} ${text || ''}`;
  if (/authentication|not logged in|invalid api key|401|oauth|log ?in/i.test(s)) return t(lang, 'err_auth');
  if (/rate_limit|rate limit|usage limit|429/i.test(s)) return t(lang, 'err_rate');
  if (/billing|credit/i.test(s)) return t(lang, 'err_billing');
  if (/overloaded|529/i.test(s)) return t(lang, 'err_overloaded');
  if (/model_not_found/i.test(s)) return t(lang, 'err_model');
  return t(lang, 'err_generic', { x: text || code || '?' });
}

function toolResultText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => (c.type === 'text' ? c.text : c.type === 'image' ? '[image]' : `[${c.type}]`))
      .join('\n');
  }
  return content == null ? '' : JSON.stringify(content);
}

/** Turns a Markdown answer into plain text that reads well aloud. */
export function forSpeech(text) {
  const cleaned = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,!?:;]|$)/g, '$1$2');
  // Each remaining line (heading, list item, paragraph) becomes a sentence.
  return cleaned
    .split('\n')
    .map((l) => l
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*[-*+•]\s+/, '')
      .replace(/^\s*\d+[.)]\s+/, '')
      .trim())
    .filter((l) => l && !/^\|.*\|$/.test(l) && !/^[-=_*]{3,}$/.test(l))
    .map((l) => (/[.!?:;,…]$/.test(l) ? l : `${l}.`))
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// ---------------- manager ----------------

export class ChatManager {
  constructor({ broadcast }) {
    this.broadcast = broadcast; // (msg, convId|null) => void
    this.runs = new Map(); // convId -> state of the running request
    this.assistIndex = new Map(); // HA conversation_id -> app conversation id
  }

  isRunning(id) {
    return this.runs.has(id);
  }

  runningIds() {
    return [...this.runs.keys()];
  }

  getConv(id) {
    return this.runs.get(id)?.conv || loadConv(id);
  }

  snapshot(id) {
    const conv = this.getConv(id);
    if (!conv) return null;
    return { ...conv, running: this.isRunning(id) };
  }

  emitItem(conv, item) {
    this.broadcast({ t: 'item', conv: conv.id, item }, conv.id);
  }

  addItem(conv, item) {
    if (!item.id) item.id = uid();
    item.ts = item.ts || Date.now();
    conv.items.push(item);
    this.emitItem(conv, item);
    return item;
  }

  addErro(conv, text) {
    const last = conv.items[conv.items.length - 1];
    if (last && last.type === 'erro' && last.text === text) return last;
    return this.addItem(conv, { type: 'erro', text });
  }

  findItem(conv, id) {
    for (let i = conv.items.length - 1; i >= 0; i -= 1) if (conv.items[i].id === id) return conv.items[i];
    return null;
  }

  setModel(id, model) {
    const conv = this.getConv(id);
    if (!conv) return;
    conv.model = model;
    if (!this.isRunning(id)) saveConv(conv);
    this.broadcast({ t: 'lista_alterada' }, null);
  }

  async send(convId, text, model, requestedLang, user = null, anexos = []) {
    const opts = loadOptions();
    const lang = resolveLang(opts.idioma, requestedLang);
    ensureInstructions(lang);
    let conv = convId ? this.getConv(convId) : null;
    if (!conv) conv = newConv(model || opts.modelo, lang, user?.id || null);
    if (this.isRunning(conv.id)) throw new Error('busy');
    if (model) conv.model = model;
    conv.lang = lang;
    const clean = String(text || '').trim();
    if (!clean && !anexos.length) throw new Error('empty');
    if (!conv.title || conv.title === 'Nova conversa') conv.title = (clean || anexos[0].nome).replace(/\s+/g, ' ').slice(0, 60);
    const item = { type: 'user', text: clean };
    if (anexos.length) item.anexos = anexos.map(publicMeta);
    this.addItem(conv, item);
    for (const a of anexos) markUsed(a.id);
    saveConv(conv);
    this.broadcast({ t: 'lista_alterada' }, null);
    this.run(conv, clean, opts, 'app', user, anexos).catch((e) => log('unexpected error in request:', e));
    return conv.id;
  }

  /**
   * Request coming from Home Assistant Assist (the "Claude Chat" integration). Waits
   * for the answer and returns only the final text, ready to be spoken.
   */
  async assist(haConvId, text, requestedLang, user = null) {
    const opts = loadOptions();
    const lang = resolveLang(opts.idioma, requestedLang);
    ensureInstructions(lang);
    const clean = String(text || '').trim();
    if (!clean) return { resposta: t(lang, 'assist_empty'), conv: null };
    let conv = null;
    const known = haConvId ? this.assistIndex.get(haConvId) : null;
    if (known) conv = this.getConv(known);
    if (!conv) {
      conv = newConv(opts.modelo_assist, lang, user?.id || null);
      conv.title = `Assist: ${clean.replace(/\s+/g, ' ').slice(0, 52)}`;
      conv.origem = 'assist';
      if (haConvId) this.assistIndex.set(haConvId, conv.id);
    }
    if (this.isRunning(conv.id)) return { resposta: t(lang, 'assist_busy'), conv: conv.id };
    conv.lang = lang;
    this.addItem(conv, { type: 'user', text: clean, origem: 'assist' });
    saveConv(conv);
    this.broadcast({ t: 'lista_alterada' }, null);
    const start = conv.items.length;
    const t0 = Date.now();
    const timer = setTimeout(() => this.stop(conv.id), ASSIST_TIMEOUT_MS);
    try {
      await this.run(conv, clean, opts, 'assist', user);
    } finally {
      clearTimeout(timer);
    }
    const timedOut = Date.now() - t0 >= ASSIST_TIMEOUT_MS - 50;
    const novos = conv.items.slice(start);
    const textos = novos.filter((i) => i.type === 'texto' && i.text && i.text.trim());
    const erro = novos.filter((i) => i.type === 'erro').pop();
    let resposta;
    if (textos.length) resposta = forSpeech(textos[textos.length - 1].text);
    else if (timedOut) resposta = t(lang, 'assist_timeout');
    else if (erro) resposta = erro.text;
    resposta = resposta || t(lang, 'assist_done');
    log(`Assist (${Math.round((Date.now() - t0) / 100) / 10}s):`, clean.slice(0, 80), '→', resposta.slice(0, 80));
    return { resposta, conv: conv.id };
  }

  stop(id) {
    const run = this.runs.get(id);
    if (!run) return;
    run.stopped = true;
    for (const resolve of run.approvals.values()) resolve('recusar');
    Promise.resolve(run.q?.interrupt?.())
      .catch(() => {})
      .finally(() => setTimeout(() => run.abort.abort(), 3000));
  }

  approve(id, toolId, decision) {
    const run = this.runs.get(id);
    const resolve = run?.approvals.get(toolId);
    if (resolve) resolve(decision);
  }

  async decide(conv, run, opts, toolName, input, o) {
    const lang = conv.lang;
    if (run.restrito && FILE_WRITE_TOOLS.has(toolName)) return { behavior: 'deny', message: t(lang, 'memory_admin_only') };
    const c = classify(toolName, input);
    if (c === 'auto') return { behavior: 'allow', updatedInput: input };
    if (c === 'deny') return { behavior: 'deny', message: t(lang, 'tool_unavailable') };
    if (run.restrito) {
      // Not an administrator: only device control, never configuration.
      if (!assistPermite(toolName, input)) return { behavior: 'deny', message: t(lang, 'admin_only') };
      if (run.modo === 'assist' || !opts.confirmar_alteracoes) return { behavior: 'allow', updatedInput: input };
    } else if (!opts.confirmar_alteracoes || run.allowAll) {
      return { behavior: 'allow', updatedInput: input };
    } else if (run.modo === 'assist') {
      // Nobody is there to press "Allow": only device control goes through.
      if (assistPermite(toolName, input)) return { behavior: 'allow', updatedInput: input };
      return { behavior: 'deny', message: t(lang, 'assist_devices_only') };
    }
    if (run.allowAll) return { behavior: 'allow', updatedInput: input };

    const toolId = o?.toolUseID || uid();
    let item = this.findItem(conv, toolId);
    if (!item) item = this.addItem(conv, { id: toolId, type: 'ferramenta', name: toolName, label: describeTool(toolName, lang), input, status: 'a_correr' });
    item.aprovacao = 'pendente';
    this.emitItem(conv, item);
    saveConv(conv);

    const decision = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve('recusar'), APPROVAL_TIMEOUT_MS);
      o?.signal?.addEventListener('abort', () => resolve('recusar'));
      run.approvals.set(toolId, (d) => {
        clearTimeout(timer);
        resolve(d);
      });
    });
    run.approvals.delete(toolId);
    if (decision === 'sempre') run.allowAll = true;
    const ok = decision === 'permitir' || decision === 'sempre';
    item.aprovacao = ok ? 'permitida' : 'recusada';
    if (!ok) item.status = 'recusada';
    this.emitItem(conv, item);
    return ok ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: t(lang, 'user_declined') };
  }

  async run(conv, text, opts, modo = 'app', user = null, anexos = []) {
    const abort = new AbortController();
    const restrito = !(user && user.admin);
    const run = { conv, abort, modo, user, restrito, approvals: new Map(), allowAll: false, stopped: false, blocks: new Map(), msgId: null, q: null, warned: false };
    this.runs.set(conv.id, run);
    this.broadcast({ t: 'a_correr', conv: conv.id, running: true }, conv.id);
    this.broadcast({ t: 'lista_alterada' }, null);

    if (opts.mcp_url) await refreshToolAnnotations(opts.mcp_url).catch(() => {});

    const env = {
      ...process.env,
      CLAUDE_AGENT_SDK_CLIENT_APP: `ha-claude-chat/${VERSION}`,
      DISABLE_AUTOUPDATER: '1',
    };
    delete env.ANTHROPIC_API_KEY;
    delete env.CLAUDE_CODE_OAUTH_TOKEN;
    if (opts.anthropic_api_key) env.ANTHROPIC_API_KEY = opts.anthropic_api_key;
    else if (opts.token_claude) env.CLAUDE_CODE_OAUTH_TOKEN = opts.token_claude;

    const mcpServers = opts.mcp_url ? { [MCP_NAME]: { type: 'http', url: opts.mcp_url } } : {};
    let stderrTail = '';

    try {
      const query = await getQuery();
      // With attachments the message goes as content blocks (images, PDFs, text files).
      let prompt = text;
      if (anexos.length) {
        const message = { type: 'user', message: { role: 'user', content: contentBlocks(text, anexos) }, parent_tool_use_id: null };
        prompt = (async function* one() {
          yield message;
        })();
      }
      const q = query({
        prompt,
        options: {
          model: conv.model || opts.modelo,
          cwd: CONFIG_DIR,
          resume: conv.sessionId || undefined,
          systemPrompt: buildSystemPrompt(opts, modo, conv.lang, user, restrito),
          tools: ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'ToolSearch'],
          mcpServers,
          settingSources: [],
          permissionMode: 'default',
          canUseTool: (name, input, o) => this.decide(conv, run, opts, name, input, o),
          // Extra guard: files outside /config are always refused, even when Claude
          // Code would not ask for permission (reads).
          hooks: {
            PreToolUse: [{
              matcher: 'Read|Glob|Grep|Edit|Write|MultiEdit|Bash',
              onFailure: 'block',
              hooks: [async (input) => {
                const deny = (reason) => ({
                  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
                });
                if (restrito && FILE_WRITE_TOOLS.has(input.tool_name)) return deny(t(conv.lang, 'memory_admin_only'));
                if (classify(input.tool_name, input.tool_input || {}) === 'deny') return deny(t(conv.lang, 'files_only_config', { dir: CONFIG_DIR }));
                return {};
              }],
            }],
          },
          includePartialMessages: true,
          abortController: abort,
          env,
          stderr: (d) => {
            stderrTail = (stderrTail + d).slice(-2000);
          },
        },
      });
      run.q = q;
      for await (const m of q) this.handle(conv, run, m);
    } catch (e) {
      if (!run.stopped) {
        const msg = String(e?.message || e);
        log('request error:', msg, stderrTail ? `| stderr: ${stderrTail.slice(-500)}` : '');
        // If the saved session no longer exists, start without it next time.
        if (/session|resume/i.test(msg) && conv.sessionId) conv.sessionId = null;
        this.addErro(conv, friendlyError(conv.lang, null, `${msg} ${stderrTail.slice(-300)}`.trim()));
      }
    } finally {
      for (const resolve of run.approvals.values()) resolve('recusar');
      for (const it of conv.items) {
        if (it.type === 'ferramenta' && it.status === 'a_correr') {
          it.status = run.stopped ? 'interrompida' : 'sem_resultado';
          if (it.aprovacao === 'pendente') it.aprovacao = 'recusada';
          this.emitItem(conv, it);
        }
        if (it.type === 'texto' && !it.final) {
          it.final = true;
          this.emitItem(conv, it);
        }
      }
      if (run.stopped) this.addItem(conv, { type: 'aviso', text: t(conv.lang, 'interrupted') });
      this.runs.delete(conv.id);
      saveConv(conv);
      this.broadcast({ t: 'a_correr', conv: conv.id, running: false }, conv.id);
      this.broadcast({ t: 'lista_alterada' }, null);
    }
  }

  handle(conv, run, m) {
    if (m.parent_tool_use_id) return; // sub-agent messages: not shown
    switch (m.type) {
      case 'system':
        if (m.subtype === 'init') {
          if (m.session_id) conv.sessionId = m.session_id;
          const srv = (m.mcp_servers || []).find((s) => s.name === MCP_NAME);
          if (srv && /fail|error|needs-auth/i.test(srv.status) && !run.warned) {
            run.warned = true;
            this.addItem(conv, { type: 'aviso', text: t(conv.lang, 'warn_mcp', { status: srv.status }) });
          }
        }
        break;
      case 'stream_event': {
        const ev = m.event || {};
        if (ev.type === 'message_start') {
          run.msgId = ev.message?.id || null;
          run.blocks.clear();
        } else if (ev.type === 'content_block_start' && ev.content_block?.type === 'text') {
          const it = this.addItem(conv, { type: 'texto', text: ev.content_block.text || '', msgId: run.msgId, final: false });
          run.blocks.set(ev.index, it);
        } else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
          const it = run.blocks.get(ev.index);
          if (it) {
            it.text += ev.delta.text;
            this.broadcast({ t: 'delta', conv: conv.id, id: it.id, text: ev.delta.text }, conv.id);
          }
        }
        break;
      }
      case 'assistant': {
        if (m.error && m.error !== 'max_output_tokens') {
          const txt = (m.message?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(' ');
          this.addErro(conv, friendlyError(conv.lang, m.error, txt));
          break;
        }
        for (const b of m.message?.content || []) {
          if (b.type === 'text') {
            let it = null;
            for (let i = conv.items.length - 1; i >= 0; i -= 1) {
              const x = conv.items[i];
              if (x.type === 'texto' && !x.final && x.msgId === m.message.id) {
                it = x;
                break;
              }
            }
            if (it) {
              it.text = b.text;
              it.final = true;
              this.emitItem(conv, it);
            } else if (b.text && b.text.trim()) {
              this.addItem(conv, { type: 'texto', text: b.text, msgId: m.message.id, final: true });
            }
          } else if (b.type === 'tool_use') {
            const it = this.findItem(conv, b.id);
            if (!it) {
              this.addItem(conv, { id: b.id, type: 'ferramenta', name: b.name, label: describeTool(b.name, conv.lang), input: b.input, status: 'a_correr' });
            } else {
              it.input = b.input;
              this.emitItem(conv, it);
            }
          }
        }
        saveConv(conv);
        break;
      }
      case 'user': {
        const content = m.message?.content;
        if (!Array.isArray(content)) break;
        for (const b of content) {
          if (b.type !== 'tool_result') continue;
          const it = this.findItem(conv, b.tool_use_id);
          if (!it) continue;
          let res = toolResultText(b.content);
          if (res.length > RESULT_MAX) res = `${res.slice(0, RESULT_MAX)}\n… (+${res.length - RESULT_MAX})`;
          it.result = res;
          if (it.status !== 'recusada') it.status = b.is_error ? 'erro' : 'ok';
          this.emitItem(conv, it);
        }
        break;
      }
      case 'result':
        if (m.session_id) conv.sessionId = m.session_id;
        if (m.is_error || (m.subtype && m.subtype !== 'success')) {
          if (!run.stopped) this.addErro(conv, friendlyError(conv.lang, m.subtype, m.result || (m.errors || []).join(' ')));
        }
        run.lastResult = { ms: m.duration_ms, cost: m.total_cost_usd };
        break;
      default:
        break;
    }
  }
}

// O "motor" do chat: corre cada pedido com o Claude Agent SDK, transmite a
// resposta para a interface e trata das confirmações de alterações.
import fs from 'node:fs';
import { CONFIG_DIR, INSTR_FILE, VERSION, loadOptions, log } from './config.mjs';
import { newConv, loadConv, saveConv, uid } from './store.mjs';
import { MCP_NAME, assistPermite, classify, describeTool, mcpStatus, refreshToolAnnotations } from './permissions.mjs';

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

function buildSystemPrompt(opts, modo = 'app') {
  const tz = process.env.TZ || 'Europe/Lisbon';
  let now;
  try {
    now = new Date().toLocaleString('pt-PT', { timeZone: tz, dateStyle: 'full', timeStyle: 'short' });
  } catch {
    now = new Date().toISOString();
  }
  const st = mcpStatus();
  const ha = opts.mcp_url
    ? [
        'Tens acesso ao Home Assistant através das ferramentas mcp__ha__* (servidor ha-mcp). Usa-as para consultar estados, histórico, automatizações, scripts e painéis, e para fazer alterações quando o utilizador pedir.',
        'Antes de criar ou alterar configuração, segue as boas práticas que o servidor indica (ha_get_skill_guide).',
        st.readOnlyMode
          ? 'Atenção: o servidor ha-mcp está em modo só de leitura (Read Only Mode). Não consegues fazer alterações; se o utilizador pedir uma, explica que tem de desligar o "Read Only Mode" na app ha-mcp.'
          : '',
      ]
    : ['O acesso ao Home Assistant não está configurado (falta o URL do servidor ha-mcp nas opções da app). Se o utilizador pedir algo da casa, explica isso.'];
  const instr = readInstructions().trim();
  return [
    'És o Claude, um assistente criado pela Anthropic, a correr como app ("Claude Chat") dentro do Home Assistant do utilizador.',
    'Responde sempre em português de Portugal, de forma clara e direta. Podes usar markdown (listas, negrito, tabelas e blocos de código).',
    `Data e hora atuais: ${now} (${tz}).`,
    '',
    '## Home Assistant',
    ...ha.filter(Boolean),
    'Não inventes estados nem valores: consulta-os. Antes de alterações grandes ou difíceis de desfazer, diz o que vais fazer.',
    'Algumas ações pedem confirmação ao utilizador na interface. Se uma ação for recusada, não insistas: pergunta como prefere avançar.',
    '',
    '## Instruções permanentes e memória',
    `O ficheiro ${INSTR_FILE} guarda as instruções e a memória que o utilizador quer que tenhas sempre. O conteúdo atual está abaixo.`,
    'Quando o utilizador pedir para memorizar, corrigir ou esquecer alguma coisa, atualiza esse ficheiro (lê-o com Read e altera-o com Edit), mantendo-o organizado e curto. Nunca guardes lá palavras-passe, tokens ou outros segredos.',
    'Não tens acesso ao claude.ai, aos projetos de lá nem a conversas feitas fora desta app.',
    '',
    '<instrucoes_do_utilizador>',
    instr || '(ainda vazio)',
    '</instrucoes_do_utilizador>',
    ...(modo === 'assist'
      ? [
          '',
          '## Modo Assist (voz)',
          'Este pedido chegou pelo Assist do Home Assistant (voz ou janela de conversa do HA) e a resposta pode ser lida em voz alta.',
          'Responde em português de Portugal com uma ou duas frases curtas, em texto simples: sem markdown, listas, tabelas, emojis ou símbolos. Escreve as unidades por extenso (por exemplo, 22 graus, 3 quilowatts).',
          'Sê rápido: vai direto à ferramenta certa (se não souberes o entity_id, procura-o com ha_search) e não descrevas os passos.',
          'Aqui podes controlar dispositivos: ligar, desligar, ajustar, correr scripts e ativar cenas. Alterar configuração (automatizações, scripts, painéis, auxiliares), abrir fechaduras ou desarmar alarmes não é permitido pelo Assist: nesses casos diz ao utilizador para usar a app Claude Chat, onde pode confirmar.',
        ]
      : []),
  ].join('\n');
}

function friendlyError(code, text = '') {
  const t = `${code || ''} ${text || ''}`;
  if (/authentication|not logged in|invalid api key|401|oauth|log ?in/i.test(t)) {
    return 'Erro de autenticação na conta Claude. Se ainda não iniciaste sessão (ou se a sessão expirou), abre as Definições (⚙) → Conta. Também pode ser uma falha de rede temporária.';
  }
  if (/rate_limit|rate limit|usage limit|429/i.test(t)) return 'Atingiste o limite de utilização da tua conta Claude. Tenta mais tarde.';
  if (/billing|credit/i.test(t)) return 'Há um problema de faturação ou créditos na conta Claude.';
  if (/overloaded|529/i.test(t)) return 'O serviço da Anthropic está sobrecarregado. Tenta daqui a pouco.';
  if (/model_not_found/i.test(t)) return 'Esse modelo não está disponível na tua conta. Escolhe outro.';
  return `Ocorreu um erro: ${text || code || 'desconhecido'}`;
}

function toolResultText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => (c.type === 'text' ? c.text : c.type === 'image' ? '[imagem]' : `[${c.type}]`))
      .join('\n');
  }
  return content == null ? '' : JSON.stringify(content);
}

export class ChatManager {
  constructor({ broadcast }) {
    this.broadcast = broadcast; // (msg, convId|null) => void
    this.runs = new Map(); // convId -> estado do pedido em curso
    this.assistIndex = new Map(); // conversation_id do HA -> id da conversa da app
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

  async send(convId, text, model) {
    const opts = loadOptions();
    let conv = convId ? this.getConv(convId) : null;
    if (!conv) conv = newConv(model || opts.modelo);
    if (this.isRunning(conv.id)) throw new Error('Já há um pedido em curso nesta conversa.');
    if (model) conv.model = model;
    const clean = String(text || '').trim();
    if (!clean) throw new Error('Mensagem vazia.');
    if (conv.title === 'Nova conversa') conv.title = clean.replace(/\s+/g, ' ').slice(0, 60);
    this.addItem(conv, { type: 'user', text: clean });
    saveConv(conv);
    this.broadcast({ t: 'lista_alterada' }, null);
    this.run(conv, clean, opts).catch((e) => log('erro inesperado no pedido:', e));
    return conv.id;
  }

  /**
   * Pedido vindo do Assist do HA (integração "Claude Chat"). Espera pela resposta
   * e devolve só o texto final, para ser dito em voz alta.
   */
  async assist(haConvId, text) {
    const opts = loadOptions();
    const clean = String(text || '').trim();
    if (!clean) return { resposta: 'Não percebi o pedido.', conv: null };
    let conv = null;
    const known = haConvId ? this.assistIndex.get(haConvId) : null;
    if (known) conv = this.getConv(known);
    if (!conv) {
      conv = newConv(opts.modelo_assist);
      conv.title = `Assist: ${clean.replace(/\s+/g, ' ').slice(0, 52)}`;
      conv.origem = 'assist';
      if (haConvId) this.assistIndex.set(haConvId, conv.id);
    }
    if (this.isRunning(conv.id)) return { resposta: 'Ainda estou a tratar do pedido anterior.', conv: conv.id };
    this.addItem(conv, { type: 'user', text: clean, origem: 'assist' });
    saveConv(conv);
    this.broadcast({ t: 'lista_alterada' }, null);
    const start = conv.items.length;
    const timer = setTimeout(() => this.stop(conv.id), ASSIST_TIMEOUT_MS);
    let timedOut = false;
    const t0 = Date.now();
    try {
      await this.run(conv, clean, opts, 'assist');
    } finally {
      clearTimeout(timer);
      timedOut = Date.now() - t0 >= ASSIST_TIMEOUT_MS - 50;
    }
    const novos = conv.items.slice(start);
    const textos = novos.filter((i) => i.type === 'texto' && i.text && i.text.trim());
    const erro = novos.filter((i) => i.type === 'erro').pop();
    let resposta;
    if (textos.length) resposta = textos[textos.length - 1].text.trim();
    else if (timedOut) resposta = 'Demorei demasiado a responder. Tenta outra vez.';
    else if (erro) resposta = erro.text;
    else resposta = 'Feito.';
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
    const c = classify(toolName, input);
    if (c === 'auto') return { behavior: 'allow', updatedInput: input };
    if (c === 'deny') return { behavior: 'deny', message: 'Esta ferramenta não está disponível nesta app.' };
    if (!opts.confirmar_alteracoes || run.allowAll) return { behavior: 'allow', updatedInput: input };
    if (run.modo === 'assist') {
      // Sem ninguém para carregar em "Permitir": só controlo de dispositivos.
      if (assistPermite(toolName, input)) return { behavior: 'allow', updatedInput: input };
      return {
        behavior: 'deny',
        message: 'Pelo Assist só podes controlar dispositivos. Para esta ação o utilizador tem de usar a app Claude Chat, onde pode confirmar.',
      };
    }

    const toolId = o?.toolUseID || uid();
    let item = this.findItem(conv, toolId);
    if (!item) item = this.addItem(conv, { id: toolId, type: 'ferramenta', name: toolName, label: describeTool(toolName), input, status: 'a_correr' });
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
    return ok
      ? { behavior: 'allow', updatedInput: input }
      : { behavior: 'deny', message: 'O utilizador recusou esta ação.' };
  }

  async run(conv, text, opts, modo = 'app') {
    const abort = new AbortController();
    const run = { conv, abort, modo, approvals: new Map(), allowAll: false, stopped: false, blocks: new Map(), msgId: null, q: null, warned: false };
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
      const q = query({
        prompt: text,
        options: {
          model: conv.model || opts.modelo,
          cwd: CONFIG_DIR,
          resume: conv.sessionId || undefined,
          systemPrompt: buildSystemPrompt(opts, modo),
          tools: ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'ToolSearch'],
          mcpServers,
          settingSources: [],
          permissionMode: 'default',
          canUseTool: (name, input, o) => this.decide(conv, run, opts, name, input, o),
          // Barreira extra: ficheiros fora de /config são sempre recusados, mesmo
          // quando o Claude Code não pediria autorização (leituras).
          hooks: {
            PreToolUse: [{
              matcher: 'Read|Glob|Grep|Edit|Write|MultiEdit|Bash',
              onFailure: 'block',
              hooks: [async (input) => {
                if (classify(input.tool_name, input.tool_input || {}) !== 'deny') return {};
                return {
                  hookSpecificOutput: {
                    hookEventName: 'PreToolUse',
                    permissionDecision: 'deny',
                    permissionDecisionReason: `Nesta app só podes usar ficheiros dentro de ${CONFIG_DIR}.`,
                  },
                };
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
        log('erro no pedido:', msg, stderrTail ? `| stderr: ${stderrTail.slice(-500)}` : '');
        // Se a sessão guardada já não existir, recomeça sem ela na próxima vez.
        if (/session|resume/i.test(msg) && conv.sessionId) conv.sessionId = null;
        this.addErro(conv, friendlyError(null, `${msg} ${stderrTail.slice(-300)}`.trim()));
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
      if (run.stopped) this.addItem(conv, { type: 'aviso', text: 'Pedido interrompido.' });
      this.runs.delete(conv.id);
      saveConv(conv);
      this.broadcast({ t: 'a_correr', conv: conv.id, running: false }, conv.id);
      this.broadcast({ t: 'lista_alterada' }, null);
    }
  }

  handle(conv, run, m) {
    if (m.parent_tool_use_id) return; // mensagens de sub-agentes: não mostrar
    switch (m.type) {
      case 'system':
        if (m.subtype === 'init') {
          if (m.session_id) conv.sessionId = m.session_id;
          const srv = (m.mcp_servers || []).find((s) => s.name === MCP_NAME);
          if (srv && /fail|error|needs-auth/i.test(srv.status) && !run.warned) {
            run.warned = true;
            this.addItem(conv, { type: 'aviso', text: `Não consegui ligar ao Home Assistant (servidor MCP: ${srv.status}). Verifica o URL nas opções da app.` });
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
          this.addErro(conv, friendlyError(m.error, txt));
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
            let it = this.findItem(conv, b.id);
            if (!it) {
              this.addItem(conv, { id: b.id, type: 'ferramenta', name: b.name, label: describeTool(b.name), input: b.input, status: 'a_correr' });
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
          if (res.length > RESULT_MAX) res = `${res.slice(0, RESULT_MAX)}\n… (${res.length - RESULT_MAX} caracteres cortados)`;
          it.result = res;
          if (it.status !== 'recusada') it.status = b.is_error ? 'erro' : 'ok';
          this.emitItem(conv, it);
        }
        break;
      }
      case 'result':
        if (m.session_id) conv.sessionId = m.session_id;
        if (m.is_error || (m.subtype && m.subtype !== 'success')) {
          if (!run.stopped) this.addErro(conv, friendlyError(m.subtype, m.result || (m.errors || []).join(' ')));
        }
        run.lastResult = { ms: m.duration_ms, custo: m.total_cost_usd };
        break;
      default:
        break;
    }
  }
}

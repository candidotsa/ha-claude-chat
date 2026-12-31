// Claude Chat for Home Assistant — interface. Created by AI (Claude).
(() => {
  'use strict';

  // ---------------- translations ----------------
  const I18N = {
    en: {
      conversations: 'Conversations', new_chat: 'New conversation', settings: 'Settings', model: 'Model',
      empty_title: 'Hi! How can I help around the house?',
      empty_text: 'Ask about the state of anything, request changes to automations, or tell me what to remember.',
      sug1: 'Which lights are on?', sug2: 'Are any devices unavailable?', sug3: 'Which automations ran in the last hour?', sug4: "Summarise today's energy use",
      placeholder: 'Write a message…', message: 'Message', send: 'Send', stop: 'Stop', close: 'Close',
      footnote: 'Claude can make mistakes. Changes to your home ask for your confirmation.',
      footnote_noconfirm: 'Claude can make mistakes. Confirmation of changes is turned off in the app options.',
      tab_account: 'Account', tab_instructions: 'Instructions and memory', tab_connection: 'Connection',
      login_step1: 'Open the link and authorise with your Claude account:', login_link: 'Open authorisation page',
      login_step2: 'Copy the code shown at the end and paste it here:', login_code: 'Authorisation code', login_finish: 'Finish',
      login: 'Sign in', logout: 'Sign out',
      account_help: 'The app uses your Claude subscription. Alternatively, you can set an API key or a token in the app options in Home Assistant.',
      instr_help: 'What Claude should always know: house rules, preferences, device names. Claude also updates this text when you ask it to remember or forget something.',
      save: 'Save', test_connection: 'Test connection',
      no_convs: 'No conversations yet.', yesterday: 'yesterday', delete_conv: 'Delete conversation', confirm_delete: 'Delete the conversation "{t}"?',
      req: 'Request', res: 'Result', approved: 'approved ·',
      st_ok: 'done', st_error: 'error', st_declined: 'declined', st_stopped: 'stopped',
      wants: 'Claude wants to: {x}', details: 'See details', allow: 'Allow', decline: 'Decline', allow_all: 'Allow everything in this request',
      no_conn: 'No connection to the app. Try again in a moment.', conn_lost: 'Connection to the app lost. Retrying…', typing: 'Claude is working',
      banner_login: 'The app is not signed in to your Claude account yet.',
      banner_mcp_missing: 'The ha-mcp server URL is missing in the app options (Settings → Apps → Claude Chat → Configuration).',
      banner_mcp_err: 'Cannot reach ha-mcp: {e}.', retry: 'Try again',
      banner_ro: 'ha-mcp is in read-only mode: Claude can look things up but cannot change anything.',
      acc_signed: 'Signed in to your Claude account{e}', acc_api_key: 'Using an API key (app options)', acc_token: 'Using a Claude token (app options)', acc_none: 'Not signed in',
      version: 'Version', ha_mcp: 'Home Assistant (ha-mcp)', mcp_not_conf: 'not configured', mcp_ok: 'connected ({n} tools)', mcp_ro: ' — read-only', mcp_err: 'error: {e}',
      default_model: 'Default model', assist_model: 'Assist model', language: 'Language', lang_auto: 'automatic', confirm_changes: 'Confirm changes', yes: 'yes', no: 'no',
      assist_title: 'Home Assistant Assist',
      assist_help: 'To make Assist (conversation dialog and voice) answer through this app, install the <b>Claude Chat</b> integration and use these details:',
      url: 'URL', token: 'Token', show: 'show', hide: 'hide', copy: 'copy', copied: 'copied', select_copy: 'select and copy',
      login_preparing: 'Preparing sign-in…', login_checking: 'Checking the code…', login_ok: 'Signed in!', logout_confirm: 'Sign out of the Claude account in this app?', logged_out: 'Signed out.',
      auth_no_link: 'Could not get the authorisation link.', auth_expired: 'The sign-in is no longer active. Start again.', auth_empty_code: 'Empty code.',
      auth_code_rejected: 'The code was not accepted.', auth_no_reply: 'No reply to the code.', failed: 'Failed.',
      saved: 'Saved. It applies from the next message.', testing: 'Testing…',
      busy: 'A request is already running in this conversation.', empty: 'Empty message.',
      ha_menu: 'Home Assistant menu',
      attach: 'Attach photos or files', drop_here: 'Drop files to attach', remove: 'Remove',
      up_unsupported: 'File type not supported: {n}. You can attach photos, PDFs and text files.', up_too_big: '{n} is too large.', up_failed: 'Could not attach {n}.',
      not_admin: 'You are not a Home Assistant administrator: you can ask Claude about the home and control devices. Changing configuration and the account is only for administrators.',
    },
    pt: {
      conversations: 'Conversas', new_chat: 'Nova conversa', settings: 'Definições', model: 'Modelo',
      empty_title: 'Olá! Em que posso ajudar na casa?',
      empty_text: 'Pergunta pelo estado de qualquer coisa, pede alterações em automatizações ou diz-me o que devo memorizar.',
      sug1: 'Que luzes estão acesas?', sug2: 'Há algum dispositivo indisponível?', sug3: 'Que automatizações correram na última hora?', sug4: 'Resume o consumo de energia de hoje',
      placeholder: 'Escreve uma mensagem…', message: 'Mensagem', send: 'Enviar', stop: 'Parar', close: 'Fechar',
      footnote: 'O Claude pode enganar-se. As alterações à casa pedem a tua confirmação.',
      footnote_noconfirm: 'O Claude pode enganar-se. A confirmação de alterações está desligada nas opções da app.',
      tab_account: 'Conta', tab_instructions: 'Instruções e memória', tab_connection: 'Ligação',
      login_step1: 'Abre o link e autoriza com a tua conta Claude:', login_link: 'Abrir página de autorização',
      login_step2: 'Copia o código que aparece no fim e cola-o aqui:', login_code: 'Código de autorização', login_finish: 'Concluir',
      login: 'Iniciar sessão', logout: 'Terminar sessão',
      account_help: 'A app usa a tua subscrição Claude. Em alternativa, podes pôr uma chave de API ou um token nas opções da app no Home Assistant.',
      instr_help: 'O que o Claude deve saber sempre: regras da casa, preferências, nomes de dispositivos. O Claude também atualiza este texto quando lhe pedes para memorizar ou esquecer algo.',
      save: 'Guardar', test_connection: 'Testar ligação',
      no_convs: 'Ainda sem conversas.', yesterday: 'ontem', delete_conv: 'Apagar conversa', confirm_delete: 'Apagar a conversa "{t}"?',
      req: 'Pedido', res: 'Resultado', approved: 'aprovada ·',
      st_ok: 'feito', st_error: 'erro', st_declined: 'recusada', st_stopped: 'interrompida',
      wants: 'O Claude quer: {x}', details: 'Ver detalhes', allow: 'Permitir', decline: 'Recusar', allow_all: 'Permitir tudo neste pedido',
      no_conn: 'Sem ligação à app. Tenta de novo daqui a pouco.', conn_lost: 'Ligação à app perdida. A tentar de novo…', typing: 'O Claude está a trabalhar',
      banner_login: 'A app ainda não tem sessão iniciada na tua conta Claude.',
      banner_mcp_missing: 'Falta o URL do servidor ha-mcp nas opções da app (Definições → Apps → Claude Chat → Configuração).',
      banner_mcp_err: 'Não consigo ligar ao ha-mcp: {e}.', retry: 'Tentar de novo',
      banner_ro: 'O ha-mcp está em modo só de leitura: o Claude consegue consultar a casa, mas não alterar nada.',
      acc_signed: 'Sessão iniciada na conta Claude{e}', acc_api_key: 'A usar uma chave de API (opções da app)', acc_token: 'A usar um token Claude (opções da app)', acc_none: 'Sem sessão iniciada',
      version: 'Versão', ha_mcp: 'Home Assistant (ha-mcp)', mcp_not_conf: 'não configurado', mcp_ok: 'ligado ({n} ferramentas)', mcp_ro: ' — só de leitura', mcp_err: 'erro: {e}',
      default_model: 'Modelo por omissão', assist_model: 'Modelo do Assist', language: 'Língua', lang_auto: 'automática', confirm_changes: 'Confirmar alterações', yes: 'sim', no: 'não',
      assist_title: 'Assist do Home Assistant',
      assist_help: 'Para o Assist (janela de conversa e voz) responder por esta app, instala a integração <b>Claude Chat</b> e usa estes dados:',
      url: 'URL', token: 'Token', show: 'mostrar', hide: 'esconder', copy: 'copiar', copied: 'copiado', select_copy: 'seleciona e copia',
      login_preparing: 'A preparar o início de sessão…', login_checking: 'A confirmar o código…', login_ok: 'Sessão iniciada!', logout_confirm: 'Terminar a sessão da conta Claude nesta app?', logged_out: 'Sessão terminada.',
      auth_no_link: 'Não consegui obter o link de autorização.', auth_expired: 'O início de sessão já não está ativo. Começa outra vez.', auth_empty_code: 'Código vazio.',
      auth_code_rejected: 'O código não foi aceite.', auth_no_reply: 'Sem resposta ao código.', failed: 'Falhou.',
      saved: 'Guardado. Vale a partir da próxima mensagem.', testing: 'A testar…',
      busy: 'Já há um pedido em curso nesta conversa.', empty: 'Mensagem vazia.',
      ha_menu: 'Menu do Home Assistant',
      attach: 'Anexar fotos ou ficheiros', drop_here: 'Larga os ficheiros para anexar', remove: 'Remover',
      up_unsupported: 'Tipo de ficheiro não suportado: {n}. Podes anexar fotos, PDFs e ficheiros de texto.', up_too_big: '{n} é demasiado grande.', up_failed: 'Não consegui anexar {n}.',
      not_admin: 'Não és administrador do Home Assistant: podes perguntar ao Claude sobre a casa e controlar dispositivos. Alterar configuração e a conta fica só para administradores.',
    },
  };

  // Language tag used for Claude's answers ("auto" follows Home Assistant / the browser).
  function detectLang() {
    try {
      const l = window.parent && window.parent !== window ? window.parent.document.documentElement.lang : '';
      if (l) return l;
    } catch {
      // different origin: ignore
    }
    return navigator.language || 'en';
  }
  let LANG_TAG = detectLang();
  let UI = /^pt\b/i.test(LANG_TAG) ? 'pt' : 'en';
  function tr(key, vars = {}) {
    let s = I18N[UI][key] ?? I18N.en[key] ?? key;
    for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  }
  function setLang(tag) {
    LANG_TAG = tag;
    UI = /^pt\b/i.test(tag) ? 'pt' : 'en';
    document.documentElement.lang = UI === 'pt' ? 'pt-PT' : 'en';
    document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = tr(e.dataset.i18n); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((e) => { e.placeholder = tr(e.dataset.i18nPlaceholder); });
    document.querySelectorAll('[data-i18n-aria]').forEach((e) => { e.setAttribute('aria-label', tr(e.dataset.i18nAria)); });
  }

  const base = location.pathname.endsWith('/') ? location.pathname : `${location.pathname}/`;
  // Opened from the integration's panel (available to every HA user), not from the app's ingress.
  const EMBED = base.includes('/api/claude_chat/ui/') && window.parent !== window;
  if (EMBED) document.body.classList.add('embed');
  const toParent = (type) => { try { window.parent.postMessage({ type }, location.origin); } catch { /* ignore */ } };
  const $ = (s, root = document) => root.querySelector(s);
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* no storage */ } },
  };

  const S = {
    convId: null, conv: null, convs: [], running: new Set(), state: null, newModel: null,
    ws: null, wsOpen: false, retry: 1000, refSeq: 0, attachments: [],
  };

  const ICON = {
    tool: '<svg viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
    file: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  };

  // ---------------- API ----------------
  async function api(path, { method = 'GET', body } = {}) {
    const r = await fetch(base + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && EMBED) toParent('claude-chat:reauth');
    if (!r.ok) throw new Error(j.error || j.erro || r.statusText); // "erro": integration 0.5
    return j;
  }

  // ---------------- markdown ----------------
  if (window.marked) window.marked.setOptions({ gfm: true, breaks: true });
  function md(text) {
    const raw = window.marked ? window.marked.parse(text || '') : esc(text).replace(/\n/g, '<br>');
    const clean = window.DOMPurify ? window.DOMPurify.sanitize(raw) : esc(text);
    const tmp = document.createElement('div');
    tmp.innerHTML = clean;
    tmp.querySelectorAll('a[href]').forEach((a) => {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    });
    return tmp.innerHTML;
  }

  // ---------------- WebSocket ----------------
  function wsSend(obj) {
    if (S.ws && S.wsOpen) {
      S.ws.send(JSON.stringify(obj));
      return true;
    }
    return false;
  }

  function connect() {
    const u = new URL(`${base}ws`, location.href);
    u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(u);
    S.ws = ws;
    ws.onopen = () => {
      S.wsOpen = true;
      S.retry = 1000;
      setBanner('connection', null);
      if (S.convId) wsSend({ t: 'open', conv: S.convId });
      loadConvList();
    };
    ws.onclose = () => {
      S.wsOpen = false;
      if (EMBED) api('api/state').catch(() => {});
      setBanner('connection', { kind: 'error', text: tr('conn_lost') });
      setTimeout(connect, S.retry);
      S.retry = Math.min(S.retry * 2, 10000);
    };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      onMessage(m);
    };
  }

  function onMessage(m) {
    switch (m.t) {
      case 'hello':
        S.running = new Set(m.running || []);
        renderConvList();
        break;
      case 'conversation':
        if (!m.conv) {
          if (S.convId) newConv();
          break;
        }
        if (m.conv.id !== S.convId) break;
        S.conv = m.conv;
        if (m.conv.running) S.running.add(m.conv.id); else S.running.delete(m.conv.id);
        renderConv();
        break;
      case 'sent':
        if (!S.convId && m.conv) {
          S.convId = m.conv;
          store.set('claude-chat-conv', m.conv);
          renderConvList();
        }
        break;
      case 'item':
        if (S.conv && m.conv === S.convId) upsertItem(m.item);
        break;
      case 'delta':
        if (S.conv && m.conv === S.convId) {
          const it = S.conv.items.find((x) => x.id === m.id);
          if (it) {
            it.text = (it.text || '') + m.text;
            scheduleRender(it);
          }
        }
        break;
      case 'running':
        if (m.running) S.running.add(m.conv); else S.running.delete(m.conv);
        if (S.conv && m.conv === S.convId) {
          S.conv.running = m.running;
          updateComposer();
          updateTyping();
        }
        renderConvList();
        break;
      case 'list_changed':
        loadConvList();
        break;
      case 'error':
        toastError(I18N.en[m.text] ? tr(m.text) : m.text);
        break;
      default:
        break;
    }
  }

  // ---------------- conversation list ----------------
  let listTimer = null;
  function loadConvList() {
    clearTimeout(listTimer);
    listTimer = setTimeout(async () => {
      try {
        S.convs = await api('api/conversations');
        S.convs.forEach((c) => { if (c.running) S.running.add(c.id); });
        renderConvList();
        if (S.conv) {
          const c = S.convs.find((x) => x.id === S.convId);
          if (c && c.title !== S.conv.title) {
            S.conv.title = c.title;
            renderTopbar();
          }
        }
      } catch (e) {
        console.warn(e);
      }
    }, 150);
  }

  function when(ts) {
    const loc = UI === 'pt' ? 'pt-PT' : undefined;
    const d = new Date(ts);
    const now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = (day(now) - day(d)) / 86400000;
    if (diff === 0) return d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
    if (diff === 1) return tr('yesterday');
    if (diff < 7) return d.toLocaleDateString(loc, { weekday: 'short' });
    return d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit' });
  }

  const titleOf = (c) => c.title || tr('new_chat');

  function renderConvList() {
    const nav = $('#conv-list');
    nav.innerHTML = '';
    if (!S.convs.length) {
      nav.append(el('div', 'list-empty', esc(tr('no_convs'))));
      return;
    }
    for (const c of S.convs) {
      const b = el('button', `conv${c.id === S.convId ? ' active' : ''}`);
      b.type = 'button';
      b.title = titleOf(c);
      if (S.running.has(c.id)) b.append(el('span', 'spin'));
      b.append(el('span', 'name', esc(titleOf(c))));
      b.append(el('span', 'when', esc(when(c.updated))));
      const del = el('span', 'delete', ICON.trash);
      del.setAttribute('role', 'button');
      del.setAttribute('aria-label', tr('delete_conv'));
      del.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (!window.confirm(tr('confirm_delete', { t: titleOf(c) }))) return;
        try {
          await api(`api/conversations/${c.id}`, { method: 'DELETE' });
          if (c.id === S.convId) newConv();
          loadConvList();
        } catch (e) {
          toastError(e.message);
        }
      });
      b.append(del);
      b.addEventListener('click', () => openConv(c.id));
      nav.append(b);
    }
  }

  // ---------------- conversation ----------------
  function openConv(id) {
    S.convId = id;
    S.conv = null;
    store.set('claude-chat-conv', id);
    $('#messages').innerHTML = '';
    $('#empty').hidden = true;
    renderConvList();
    closeMenu();
    if (!wsSend({ t: 'open', conv: id })) {
      api(`api/conversations/${id}`).then((c) => {
        if (S.convId === id) {
          S.conv = c;
          renderConv();
        }
      }).catch(() => newConv());
    }
  }

  function newConv() {
    S.convId = null;
    S.conv = null;
    S.newModel = null;
    store.set('claude-chat-conv', null);
    wsSend({ t: 'open', conv: null });
    $('#messages').innerHTML = '';
    $('#empty').hidden = false;
    renderTopbar();
    updateComposer();
    renderConvList();
    closeMenu();
    $('#input').focus();
  }

  function renderTopbar() {
    $('#title').textContent = S.conv ? titleOf(S.conv) : tr('new_chat');
    const fallback = S.state?.model || 'sonnet';
    $('#sel-model').value = (S.conv && S.conv.model) || S.newModel || fallback;
  }

  function renderConv() {
    const box = $('#messages');
    box.innerHTML = '';
    $('#empty').hidden = Boolean(S.conv && S.conv.items.length);
    if (S.conv) for (const it of S.conv.items) box.append(renderItem(it));
    renderTopbar();
    updateComposer();
    updateTyping();
    scrollToEnd(true);
  }

  function upsertItem(item) {
    const items = S.conv.items;
    const i = items.findIndex((x) => x.id === item.id);
    if (i >= 0) items[i] = item; else items.push(item);
    $('#empty').hidden = true;
    const box = $('#messages');
    const old = box.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
    const node = renderItem(item);
    const near = nearBottom();
    if (old) old.replaceWith(node); else box.insertBefore(node, $('#typing') || null);
    updateTyping();
    if (near) scrollToEnd();
  }

  const toRender = new Set();
  let raf = null;
  function scheduleRender(item) {
    toRender.add(item);
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = null;
      const near = nearBottom();
      for (const queued of toRender) {
        // The item may have been replaced by its final version meanwhile: use the current one.
        const it = (S.conv && S.conv.items.find((x) => x.id === queued.id)) || queued;
        const node = $('#messages').querySelector(`[data-id="${CSS.escape(it.id)}"]`);
        if (node) {
          node.innerHTML = md(it.text);
          node.classList.toggle('cursor', !it.final);
        } else {
          upsertItem(it);
        }
      }
      toRender.clear();
      updateTyping();
      if (near) scrollToEnd();
    });
  }

  function inputSummary(name, input) {
    if (!input || typeof input !== 'object') return '';
    const short = name.replace(/^mcp__ha__/, '');
    const parts = [];
    if (short === 'ha_call_service' && input.domain && input.service) parts.push(`<code>${esc(`${input.domain}.${input.service}`)}</code>`);
    const keys = ['entity_id', 'alias', 'name', 'title', 'identifier', 'automation_id', 'script_id', 'scene_id', 'slug', 'action', 'run', 'url_path', 'description'];
    for (const k of keys) {
      const v = input[k] ?? input.config?.[k] ?? input.data?.[k];
      if (v == null || v === '') continue;
      const txt = Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
      parts.push(`${esc(k)}: <code>${esc(txt.length > 120 ? `${txt.slice(0, 117)}…` : txt)}</code>`);
      if (parts.length >= 4) break;
    }
    return parts.join(' · ');
  }

  function pretty(v) {
    if (typeof v === 'string') {
      try { return JSON.stringify(JSON.parse(v), null, 2); } catch { return v; }
    }
    try { return JSON.stringify(v, null, 2); } catch { return String(v); }
  }

  function renderItem(it) {
    let node;
    switch (it.type) {
      case 'user': {
        node = el('div', `msg-user${it.text ? '' : ' only-attachments'}`);
        if (it.attachments && it.attachments.length) {
          const box = el('div', 'msg-attachments');
          for (const a of it.attachments) {
            const url = `${base}api/attachments/${a.id}`;
            if (a.kind === 'image') {
              const link = el('a', 'photo');
              link.href = url;
              link.target = '_blank';
              link.rel = 'noopener';
              const img = el('img');
              img.src = url;
              img.alt = a.name;
              img.loading = 'lazy';
              link.append(img);
              box.append(link);
            } else {
              const link = el('a', 'file-link', ICON.file);
              link.href = url;
              link.target = '_blank';
              link.rel = 'noopener';
              link.append(el('span', null, esc(a.name)));
              box.append(link);
            }
          }
          node.append(box);
        }
        if (it.text) node.append(document.createTextNode(it.text));
        break;
      }
      case 'text':
        node = el('div', `msg-text${it.final ? '' : ' cursor'}`, md(it.text));
        break;
      case 'tool':
        node = it.approval === 'pending' ? renderApproval(it) : renderTool(it);
        break;
      case 'notice':
        node = el('div', 'notice');
        node.textContent = it.text;
        break;
      case 'error':
        node = el('div', 'error-msg');
        node.textContent = it.text;
        break;
      default:
        node = el('div', 'notice');
        node.textContent = it.text || '';
    }
    node.dataset.id = it.id;
    return node;
  }

  function renderTool(it) {
    const wrap = el('div', 'tool');
    const det = el('details');
    const sum = el('summary');
    sum.innerHTML = ICON.tool;
    const label = it.label || String(it.name || '').replace(/^mcp__ha__/, '');
    sum.append(el('span', 'lbl', esc(label)));
    if (it.approval === 'allowed') sum.append(el('span', 'state', esc(tr('approved'))));
    if (it.status === 'running') sum.append(el('span', 'spin'));
    else if (I18N.en[`st_${it.status}`]) sum.append(el('span', `state ${it.status}`, esc(tr(`st_${it.status}`))));
    det.append(sum);
    const bodyEl = el('div', 'tool-body');
    bodyEl.append(el('h4', null, esc(tr('req'))));
    const pre1 = el('pre');
    pre1.textContent = `${it.name}\n${pretty(it.input)}`;
    bodyEl.append(pre1);
    if (it.result != null && it.result !== '') {
      bodyEl.append(el('h4', null, esc(tr('res'))));
      const pre2 = el('pre');
      pre2.textContent = pretty(it.result);
      bodyEl.append(pre2);
    }
    det.append(bodyEl);
    wrap.append(det);
    return wrap;
  }

  function renderApproval(it) {
    const box = el('div', 'approve');
    const label = it.label || String(it.name || '').replace(/^mcp__ha__/, '');
    box.append(el('div', 'q', esc(tr('wants', { x: label }))));
    const r = inputSummary(it.name, it.input);
    if (r) box.append(el('div', 'input-summary', r));
    const det = el('details');
    det.append(el('summary', null, esc(tr('details'))));
    const pre = el('pre');
    pre.textContent = `${it.name}\n${pretty(it.input)}`;
    det.append(pre);
    box.append(det);
    const bt = el('div', 'buttons');
    const mk = (key, cls, decision) => {
      const b = el('button', cls, esc(tr(key)));
      b.type = 'button';
      b.addEventListener('click', () => {
        bt.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        if (!wsSend({ t: 'approve', conv: S.convId, id: it.id, decision })) {
          toastError(tr('no_conn'));
          bt.querySelectorAll('button').forEach((x) => { x.disabled = false; });
        }
      });
      return b;
    };
    bt.append(mk('allow', 'btn-primary', 'allow'), mk('decline', 'btn-ghost', 'decline'), mk('allow_all', 'btn-ghost', 'always'));
    box.append(bt);
    return box;
  }

  function updateTyping() {
    const box = $('#messages');
    let tEl = $('#typing');
    const running = Boolean(S.conv && S.running.has(S.conv.id));
    const items = S.conv ? S.conv.items : [];
    const last = items[items.length - 1];
    const streaming = last && last.type === 'text' && !last.final;
    const waiting = items.some((x) => x.type === 'tool' && x.approval === 'pending');
    const show = running && !streaming && !waiting;
    if (show && !tEl) {
      tEl = el('div', 'typing-dots', '<i></i><i></i><i></i>');
      tEl.id = 'typing';
      tEl.setAttribute('aria-label', tr('typing'));
      box.append(tEl);
    } else if (!show && tEl) {
      tEl.remove();
    } else if (show && tEl && tEl !== box.lastElementChild) {
      box.append(tEl);
    }
  }

  function nearBottom() {
    const c = $('#conversation');
    return c.scrollHeight - c.scrollTop - c.clientHeight < 140;
  }
  function scrollToEnd(instant) {
    const c = $('#conversation');
    if (instant) {
      c.style.scrollBehavior = 'auto';
      c.scrollTop = c.scrollHeight;
      c.style.scrollBehavior = '';
    } else c.scrollTop = c.scrollHeight;
  }

  // ---------------- composer ----------------
  const inputBox = $('#input');
  function autosize() {
    inputBox.style.height = 'auto';
    inputBox.style.height = `${Math.min(inputBox.scrollHeight, window.innerHeight * 0.4)}px`;
  }
  function updateComposer() {
    const running = Boolean(S.convId && S.running.has(S.convId));
    const ready = S.attachments.filter((a) => a.meta).length;
    const uploading = S.attachments.some((a) => a.state === 'uploading');
    $('#btn-send').hidden = running;
    $('#btn-stop').hidden = !running;
    $('#btn-send').disabled = uploading || (!inputBox.value.trim() && !ready);
  }
  function sendMessage(text) {
    const tx = (text ?? inputBox.value).trim();
    const ids = S.attachments.filter((a) => a.meta).map((a) => a.meta.id);
    if (!tx && !ids.length) return;
    if (S.attachments.some((a) => a.state === 'uploading')) return;
    if (S.convId && S.running.has(S.convId)) return;
    const model = $('#sel-model').value;
    const ok = wsSend({ t: 'send', conv: S.convId, text: tx, attachments: ids, model, lang: LANG_TAG, ref: ++S.refSeq });
    if (!ok) {
      toastError(tr('no_conn'));
      return;
    }
    inputBox.value = '';
    clearAttachments();
    autosize();
    updateComposer();
    $('#empty').hidden = true;
  }

  // ---------------- attachments ----------------
  // Photos are reduced in the browser (Claude works best up to ~1568 px) before upload.
  async function shrinkImage(file) {
    if (!/^image\//.test(file.type) || file.type === 'image/gif') return file;
    try {
      const bmp = await createImageBitmap(file);
      const max = 1568;
      const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size < 1500000 && /^image\/(jpeg|png|webp)$/.test(file.type)) return file;
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
      if (!blob) return file;
      return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' });
    } catch {
      return file;
    }
  }

  async function addFiles(fileList) {
    for (const original of Array.from(fileList || []).slice(0, 10)) {
      const a = { tmp: Math.random().toString(36).slice(2), name: original.name || 'photo.jpg', state: 'uploading', meta: null, preview: null };
      if (/^image\//.test(original.type)) a.preview = URL.createObjectURL(original);
      S.attachments.push(a);
      renderAttachments();
      updateComposer();
      try {
        const file = await shrinkImage(original);
        const r = await fetch(`${base}api/attachments`, {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name || a.name) },
          body: file,
        });
        const j = await r.json().catch(() => ({}));
        if (r.status === 401 && EMBED) toParent('claude-chat:reauth');
        if (!r.ok) {
          const key = j.error === 'unsupported' ? 'up_unsupported' : j.error === 'too_big' ? 'up_too_big' : 'up_failed';
          throw new Error(tr(key, { n: a.name }));
        }
        a.meta = j;
        a.state = 'ok';
      } catch (e) {
        a.state = 'error';
        toastError(e.message || tr('up_failed', { n: a.name }));
        setTimeout(() => removeAttachment(a.tmp), 4000);
      }
      renderAttachments();
      updateComposer();
    }
  }

  function removeAttachment(tmp) {
    const i = S.attachments.findIndex((a) => a.tmp === tmp);
    if (i < 0) return;
    if (S.attachments[i].preview) URL.revokeObjectURL(S.attachments[i].preview);
    S.attachments.splice(i, 1);
    renderAttachments();
    updateComposer();
  }

  function clearAttachments() {
    for (const a of S.attachments) if (a.preview) URL.revokeObjectURL(a.preview);
    S.attachments = [];
    renderAttachments();
  }

  function renderAttachments() {
    const box = $('#attach-list');
    box.innerHTML = '';
    box.hidden = !S.attachments.length;
    for (const a of S.attachments) {
      const chip = el('div', `attachment${a.preview ? ' img' : ''}${a.state === 'uploading' ? ' uploading' : ''}${a.state === 'error' ? ' error' : ''}`);
      chip.title = a.name;
      if (a.preview) {
        const img = el('img');
        img.src = a.preview;
        img.alt = a.name;
        chip.append(img);
      } else {
        chip.innerHTML = ICON.file;
        chip.append(el('span', 'file-name', esc(a.name)));
      }
      if (a.state === 'uploading') chip.append(el('span', 'spin'));
      const x = el('button', 'remove', '×');
      x.type = 'button';
      x.setAttribute('aria-label', tr('remove'));
      x.addEventListener('click', () => removeAttachment(a.tmp));
      chip.append(x);
      box.append(chip);
    }
  }

  $('#btn-attach').addEventListener('click', () => $('#files').click());
  $('#files').addEventListener('change', (e) => {
    addFiles(e.target.files);
    e.target.value = '';
  });
  inputBox.addEventListener('paste', (e) => {
    const fs = e.clipboardData && e.clipboardData.files;
    if (fs && fs.length) {
      e.preventDefault();
      addFiles(fs);
    }
  });
  let dragDepth = 0;
  const mainEl = $('#main');
  mainEl.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    dragDepth += 1;
    $('#drop').hidden = false;
  });
  mainEl.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) $('#drop').hidden = true;
  });
  mainEl.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault();
  });
  mainEl.addEventListener('drop', (e) => {
    dragDepth = 0;
    $('#drop').hidden = true;
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      e.preventDefault();
      addFiles(e.dataTransfer.files);
    }
  });
  inputBox.addEventListener('input', () => {
    autosize();
    updateComposer();
  });
  const touch = window.matchMedia('(pointer: coarse)').matches;
  inputBox.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !touch) {
      e.preventDefault();
      sendMessage();
    }
  });
  $('#composer').addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage();
  });
  $('#btn-stop').addEventListener('click', () => wsSend({ t: 'stop', conv: S.convId }));
  document.querySelectorAll('.suggestions .chip').forEach((b) => b.addEventListener('click', () => sendMessage(b.textContent)));
  $('#sel-model').addEventListener('change', (e) => {
    const v = e.target.value;
    if (S.convId) {
      wsSend({ t: 'model', conv: S.convId, model: v });
      if (S.conv) S.conv.model = v;
    } else S.newModel = v;
  });
  $('#btn-new').addEventListener('click', newConv);
  $('#btn-ha-menu').addEventListener('click', () => toParent('claude-chat:ha-menu'));

  // ---------------- menu (phone) ----------------
  function closeMenu() {
    $('#sidebar').classList.remove('open');
    $('#scrim').hidden = true;
  }
  $('#btn-menu').addEventListener('click', () => {
    $('#sidebar').classList.add('open');
    $('#scrim').hidden = false;
  });
  $('#scrim').addEventListener('click', closeMenu);

  // ---------------- banners ----------------
  const banners = new Map();
  function setBanner(key, b) {
    if (b) banners.set(key, b); else banners.delete(key);
    const box = $('#banners');
    box.innerHTML = '';
    for (const [, v] of banners) {
      const d = el('div', `banner${v.kind === 'error' ? ' error' : ''}`);
      d.append(el('span', null, esc(v.text)));
      if (v.action) {
        const btn = el('button', 'btn-ghost', esc(v.action.text));
        btn.type = 'button';
        btn.addEventListener('click', v.action.fn);
        d.append(btn);
      }
      box.append(d);
    }
  }
  let toastTimer = null;
  function toastError(text) {
    setBanner('toast', { kind: 'error', text });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setBanner('toast', null), 6000);
  }

  async function loadState(force) {
    try {
      const e = await api(`api/state${force ? '?force=1' : ''}`);
      S.state = e;
      if (e.language && e.language !== 'auto' && e.language !== LANG_TAG) {
        setLang(e.language);
        renderConvList();
      }
      $('.footnote').textContent = tr(e.confirm_changes === false ? 'footnote_noconfirm' : 'footnote');
      const account = e.account || {};
      const admin = e.user ? e.user.admin : true;
      document.body.classList.toggle('not-admin', !admin);
      $('.tab[data-tab=instructions]').hidden = !admin;
      $('#not-admin').hidden = admin;
      $('#version').textContent = `Claude Chat ${e.version}${e.user && e.user.name ? ` · ${e.user.name}` : ''}`;
      setBanner('account', account.loggedIn || account.viaOption ? null : {
        text: tr('banner_login'),
        action: admin ? { text: tr('login'), fn: () => openSettings('account') } : null,
      });
      let mcp = null;
      if (!e.mcp.configured) mcp = { kind: 'error', text: tr('banner_mcp_missing') };
      else if (!e.mcp.ok) mcp = { kind: 'error', text: tr('banner_mcp_err', { e: e.mcp.error || '?' }), action: { text: tr('retry'), fn: () => loadState(true) } };
      else if (e.mcp.readOnlyMode) mcp = { text: tr('banner_ro') };
      setBanner('mcp', mcp);
      if (!S.conv) renderTopbar();
      return e;
    } catch (err) {
      console.warn(err);
      return null;
    }
  }

  // ---------------- settings ----------------
  const dlg = $('#dlg');
  function showTab(tab) {
    dlg.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === tab));
    dlg.querySelectorAll('.panel').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  }
  dlg.querySelectorAll('.tab').forEach((x) => x.addEventListener('click', () => showTab(x.dataset.tab)));

  function renderAccount() {
    const c = S.state?.account || {};
    const row = $('#account-state');
    if (c.loggedIn) {
      row.innerHTML = `<span class="dot ok"></span> ${esc(tr('acc_signed', { e: c.email ? ` (${c.email})` : '' }))}`;
    } else if (c.viaOption) {
      row.innerHTML = `<span class="dot ok"></span> ${esc(tr(c.viaOption === 'api_key' ? 'acc_api_key' : 'acc_token'))}`;
    } else {
      row.innerHTML = `<span class="dot bad"></span> ${esc(tr('acc_none'))}`;
    }
    const admin = S.state?.user ? S.state.user.admin : true;
    $('#btn-login').hidden = Boolean(c.loggedIn) || !admin;
    $('#btn-logout').hidden = !c.loggedIn || !admin;
  }

  function renderConnection() {
    const e = S.state;
    if (!e) return;
    const m = e.mcp || {};
    const mcpTxt = !m.configured ? tr('mcp_not_conf') : m.ok ? tr('mcp_ok', { n: m.tools }) + (m.readOnlyMode ? tr('mcp_ro') : '') : tr('mcp_err', { e: m.error || '?' });
    const dot = !m.configured || !m.ok ? 'bad' : m.readOnlyMode ? 'partial' : 'ok';
    $('#about').innerHTML = `<dl class="state-table">
      <dt>${esc(tr('version'))}</dt><dd>${esc(e.version)}</dd>
      <dt>${esc(tr('ha_mcp'))}</dt><dd><span class="dot ${dot}" style="display:inline-block;margin-right:6px"></span>${esc(mcpTxt)}</dd>
      <dt>${esc(tr('default_model'))}</dt><dd>${esc(e.model)}</dd>
      <dt>${esc(tr('assist_model'))}</dt><dd>${esc(e.assist_model || 'haiku')}</dd>
      <dt>${esc(tr('language'))}</dt><dd>${esc(!e.language || e.language === 'auto' ? `${tr('lang_auto')} (${LANG_TAG})` : e.language)}</dd>
      <dt>${esc(tr('confirm_changes'))}</dt><dd>${esc(tr(e.confirm_changes ? 'yes' : 'no'))}</dd>
    </dl>
    <div class="assist-block" ${e.user && !e.user.admin ? 'hidden' : ''}>
      <h3>${esc(tr('assist_title'))}</h3>
      <p class="help">${tr('assist_help')}</p>
      <dl class="state-table" id="assist-info"><dt>${esc(tr('url'))}</dt><dd>…</dd><dt>${esc(tr('token'))}</dt><dd>…</dd></dl>
    </div>`;
    if (!e.user || e.user.admin) loadAssistInfo();
  }

  async function loadAssistInfo() {
    try {
      const r = await api('api/assist/token');
      const box = $('#assist-info');
      if (!box) return;
      box.innerHTML = '';
      const row = (label, value, secret) => {
        box.append(el('dt', null, esc(label)));
        const dd = el('dd', 'mono');
        const span = el('span');
        span.textContent = secret ? '•'.repeat(16) : value;
        dd.append(span, ' ');
        if (secret) {
          const showBtn = el('button', 'btn-link', esc(tr('show')));
          showBtn.type = 'button';
          showBtn.addEventListener('click', () => {
            const shown = span.textContent === value;
            span.textContent = shown ? '•'.repeat(16) : value;
            showBtn.textContent = tr(shown ? 'show' : 'hide');
          });
          dd.append(showBtn, ' ');
        }
        const copyBtn = el('button', 'btn-link', esc(tr('copy')));
        copyBtn.type = 'button';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(value);
            copyBtn.textContent = tr('copied');
          } catch {
            span.textContent = value;
            copyBtn.textContent = tr('select_copy');
          }
          setTimeout(() => { copyBtn.textContent = tr('copy'); }, 2000);
        });
        dd.append(copyBtn);
        box.append(dd);
      };
      row(tr('url'), r.url, false);
      row(tr('token'), r.token, true);
    } catch (e) {
      console.warn(e);
    }
  }

  async function openSettings(tab = 'account') {
    showTab(tab);
    msg('#login-msg', '');
    msg('#instr-msg', '');
    if (!dlg.open) dlg.showModal();
    closeMenu();
    renderAccount();
    renderConnection();
    await loadState();
    renderAccount();
    renderConnection();
    if (S.state?.user && !S.state.user.admin) return;
    try {
      const r = await api(`api/instructions?lang=${encodeURIComponent(LANG_TAG)}`);
      $('#instructions').value = r.text;
      $('#instr-path').textContent = r.path;
    } catch (e) {
      msg('#instr-msg', e.message, 'error');
    }
  }
  $('#btn-settings').addEventListener('click', () => openSettings('account'));

  function msg(sel, text, kind) {
    const m = $(sel);
    m.textContent = text || '';
    m.className = `msg${kind ? ` ${kind}` : ''}`;
  }
  const authMsg = (r) => `${r.error ? tr(r.error) : tr('failed')} ${r.detail || ''}`.trim();

  $('#btn-login').addEventListener('click', async () => {
    const b = $('#btn-login');
    b.disabled = true;
    msg('#login-msg', tr('login_preparing'));
    try {
      const r = await api('api/auth/start', { method: 'POST' });
      if (r.ok) {
        $('#login-link').href = r.url;
        $('#login-steps').hidden = false;
        $('#login-code').value = '';
        msg('#login-msg', '');
        $('#login-code').focus();
      } else {
        msg('#login-msg', authMsg(r), 'error');
      }
    } catch (e) {
      msg('#login-msg', e.message, 'error');
    } finally {
      b.disabled = false;
    }
  });

  $('#btn-login-code').addEventListener('click', async () => {
    const b = $('#btn-login-code');
    const code = $('#login-code').value.trim();
    if (!code) return;
    b.disabled = true;
    msg('#login-msg', tr('login_checking'));
    try {
      const r = await api('api/auth/code', { method: 'POST', body: { code } });
      if (r.ok) {
        msg('#login-msg', tr('login_ok'), 'ok');
        $('#login-steps').hidden = true;
        await loadState(true);
        renderAccount();
      } else {
        msg('#login-msg', authMsg(r), 'error');
      }
    } catch (e) {
      msg('#login-msg', e.message, 'error');
    } finally {
      b.disabled = false;
    }
  });

  $('#btn-logout').addEventListener('click', async () => {
    if (!window.confirm(tr('logout_confirm'))) return;
    try {
      await api('api/auth/logout', { method: 'POST' });
      await loadState(true);
      renderAccount();
      msg('#login-msg', tr('logged_out'));
    } catch (e) {
      msg('#login-msg', e.message, 'error');
    }
  });

  $('#btn-instr-save').addEventListener('click', async () => {
    try {
      await api('api/instructions', { method: 'PUT', body: { text: $('#instructions').value } });
      msg('#instr-msg', tr('saved'), 'ok');
    } catch (e) {
      msg('#instr-msg', e.message, 'error');
    }
  });

  $('#btn-test').addEventListener('click', async () => {
    $('#about').innerHTML = `<p class="help">${esc(tr('testing'))}</p>`;
    await loadState(true);
    renderConnection();
  });

  // ---------------- start ----------------
  setLang(LANG_TAG);
  (async () => {
    await loadState();
    const last = store.get('claude-chat-conv');
    connect();
    loadConvList();
    if (last) openConv(last); else newConv();
    setInterval(() => loadState(), 5 * 60 * 1000);
  })();
})();

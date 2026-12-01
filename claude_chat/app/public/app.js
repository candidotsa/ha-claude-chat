// Claude Chat para Home Assistant — interface. Criado por IA (Claude).
(() => {
  'use strict';

  const base = location.pathname.endsWith('/') ? location.pathname : `${location.pathname}/`;
  const $ = (s, el = document) => el.querySelector(s);
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sem armazenamento */ } },
  };

  const S = {
    convId: null,
    conv: null,
    lista: [],
    running: new Set(),
    estado: null,
    modeloNovo: null,
    ws: null,
    wsOpen: false,
    retry: 1000,
    refSeq: 0,
  };

  const ICON = {
    tool: '<svg viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
    chev: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
  };

  // ---------------- API ----------------
  async function api(path, { method = 'GET', body } = {}) {
    const r = await fetch(base + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || r.statusText);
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
      setBanner('ligacao', null);
      if (S.convId) wsSend({ t: 'abrir', conv: S.convId });
      loadLista();
    };
    ws.onclose = () => {
      S.wsOpen = false;
      setBanner('ligacao', { tipo: 'erro', texto: 'Ligação à app perdida. A tentar de novo…' });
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
      case 'ola':
        S.running = new Set(m.a_correr || []);
        $('#versao').textContent = `Claude Chat ${m.versao}`;
        renderLista();
        break;
      case 'conversa':
        if (!m.conv) {
          if (S.convId) novaConversa();
          break;
        }
        if (m.conv.id !== S.convId) break;
        S.conv = m.conv;
        if (m.conv.running) S.running.add(m.conv.id); else S.running.delete(m.conv.id);
        renderConversa();
        break;
      case 'enviado':
        if (!S.convId && m.conv) {
          S.convId = m.conv;
          store.set('claude-chat-conv', m.conv);
          renderLista();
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
      case 'a_correr':
        if (m.running) S.running.add(m.conv); else S.running.delete(m.conv);
        if (S.conv && m.conv === S.convId) {
          S.conv.running = m.running;
          updateComposer();
          updateTyping();
        }
        renderLista();
        break;
      case 'lista_alterada':
        loadLista();
        break;
      case 'erro':
        toastErro(m.texto);
        break;
      default:
        break;
    }
  }

  // ---------------- lista de conversas ----------------
  let listaTimer = null;
  function loadLista() {
    clearTimeout(listaTimer);
    listaTimer = setTimeout(async () => {
      try {
        S.lista = await api('api/conversas');
        S.lista.forEach((c) => { if (c.running) S.running.add(c.id); });
        renderLista();
        if (S.conv) {
          const c = S.lista.find((x) => x.id === S.convId);
          if (c && c.title !== S.conv.title) {
            S.conv.title = c.title;
            renderTopo();
          }
        }
      } catch (e) {
        console.warn(e);
      }
    }, 150);
  }

  function quando(ts) {
    const d = new Date(ts);
    const now = new Date();
    const dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = (dia(now) - dia(d)) / 86400000;
    if (diff === 0) return d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
    if (diff === 1) return 'ontem';
    if (diff < 7) return d.toLocaleDateString('pt-PT', { weekday: 'short' });
    return d.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' });
  }

  function renderLista() {
    const nav = $('#lista');
    nav.innerHTML = '';
    if (!S.lista.length) {
      nav.append(el('div', 'lista-vazia', 'Ainda sem conversas.'));
      return;
    }
    for (const c of S.lista) {
      const b = el('button', `conv${c.id === S.convId ? ' ativa' : ''}`);
      b.type = 'button';
      b.title = c.title;
      if (S.running.has(c.id)) b.append(el('span', 'spin'));
      b.append(el('span', 'nome', esc(c.title)));
      b.append(el('span', 'quando', esc(quando(c.updated))));
      const del = el('span', 'apagar', ICON.trash);
      del.setAttribute('role', 'button');
      del.setAttribute('aria-label', 'Apagar conversa');
      del.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (!window.confirm(`Apagar a conversa "${c.title}"?`)) return;
        try {
          await api(`api/conversas/${c.id}`, { method: 'DELETE' });
          if (c.id === S.convId) novaConversa();
          loadLista();
        } catch (e) {
          toastErro(e.message);
        }
      });
      b.append(del);
      b.addEventListener('click', () => abrirConversa(c.id));
      nav.append(b);
    }
  }

  // ---------------- conversa ----------------
  function abrirConversa(id) {
    S.convId = id;
    S.conv = null;
    store.set('claude-chat-conv', id);
    $('#mensagens').innerHTML = '';
    $('#vazio').hidden = true;
    renderLista();
    fecharMenu();
    if (!wsSend({ t: 'abrir', conv: id })) {
      api(`api/conversas/${id}`).then((c) => {
        if (S.convId === id) {
          S.conv = c;
          renderConversa();
        }
      }).catch(() => novaConversa());
    }
  }

  function novaConversa() {
    S.convId = null;
    S.conv = null;
    S.modeloNovo = null;
    store.set('claude-chat-conv', null);
    wsSend({ t: 'abrir', conv: null });
    $('#mensagens').innerHTML = '';
    $('#vazio').hidden = false;
    renderTopo();
    updateComposer();
    renderLista();
    fecharMenu();
    $('#entrada').focus();
  }

  function renderTopo() {
    $('#titulo').textContent = S.conv ? S.conv.title : 'Nova conversa';
    const padrao = S.estado?.modelo || 'sonnet';
    $('#sel-modelo').value = (S.conv && S.conv.model) || S.modeloNovo || padrao;
  }

  function renderConversa() {
    const box = $('#mensagens');
    box.innerHTML = '';
    $('#vazio').hidden = Boolean(S.conv && S.conv.items.length);
    if (S.conv) for (const it of S.conv.items) box.append(renderItem(it));
    renderTopo();
    updateComposer();
    updateTyping();
    scrollFim(true);
  }

  function upsertItem(item) {
    const items = S.conv.items;
    const i = items.findIndex((x) => x.id === item.id);
    if (i >= 0) items[i] = item; else items.push(item);
    $('#vazio').hidden = true;
    const box = $('#mensagens');
    const old = box.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
    const node = renderItem(item);
    const perto = estaPertoDoFim();
    if (old) old.replaceWith(node); else box.insertBefore(node, $('#typing') || null);
    updateTyping();
    if (perto) scrollFim();
  }

  const pendentes = new Set();
  let raf = null;
  function scheduleRender(item) {
    pendentes.add(item);
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = null;
      const perto = estaPertoDoFim();
      for (const it of pendentes) {
        const node = $('#mensagens').querySelector(`[data-id="${CSS.escape(it.id)}"]`);
        if (node) {
          node.innerHTML = md(it.text);
          node.classList.toggle('cursor', !it.final);
        } else {
          upsertItem(it);
        }
      }
      pendentes.clear();
      updateTyping();
      if (perto) scrollFim();
    });
  }

  function resumoInput(name, input) {
    if (!input || typeof input !== 'object') return '';
    const short = name.replace(/^mcp__ha__/, '');
    const parts = [];
    if (short === 'ha_call_service' && input.domain && input.service) parts.push(`<code>${esc(`${input.domain}.${input.service}`)}</code>`);
    const keys = ['entity_id', 'alias', 'name', 'title', 'identifier', 'automation_id', 'script_id', 'slug', 'action', 'url_path', 'description'];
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

  const ESTADOS = { a_correr: '', ok: 'feito', erro: 'erro', recusada: 'recusada', interrompida: 'interrompida', sem_resultado: '' };

  function renderItem(it) {
    let node;
    switch (it.type) {
      case 'user':
        node = el('div', 'msg-user');
        node.textContent = it.text;
        break;
      case 'texto':
        node = el('div', `msg-texto${it.final ? '' : ' cursor'}`, md(it.text));
        break;
      case 'ferramenta':
        node = it.aprovacao === 'pendente' ? renderAprovacao(it) : renderFerramenta(it);
        break;
      case 'aviso':
        node = el('div', 'aviso');
        node.textContent = it.text;
        break;
      case 'erro':
        node = el('div', 'erro-msg');
        node.textContent = it.text;
        break;
      default:
        node = el('div', 'aviso');
        node.textContent = it.text || '';
    }
    node.dataset.id = it.id;
    return node;
  }

  function renderFerramenta(it) {
    const wrap = el('div', 'ferramenta');
    const det = el('details');
    const sum = el('summary');
    sum.innerHTML = ICON.tool;
    const label = it.label || String(it.name || '').replace(/^mcp__ha__/, '');
    sum.append(el('span', 'lbl', esc(label)));
    if (it.aprovacao === 'permitida') sum.append(el('span', 'estado', 'aprovada ·'));
    if (it.status === 'a_correr') sum.append(el('span', 'spin'));
    else if (ESTADOS[it.status]) sum.append(el('span', `estado ${it.status}`, esc(ESTADOS[it.status])));
    det.append(sum);
    const corpo = el('div', 'corpo');
    corpo.append(el('h4', null, 'Pedido'));
    const pre1 = el('pre');
    pre1.textContent = `${it.name}\n${pretty(it.input)}`;
    corpo.append(pre1);
    if (it.result != null && it.result !== '') {
      corpo.append(el('h4', null, 'Resultado'));
      const pre2 = el('pre');
      pre2.textContent = pretty(it.result);
      corpo.append(pre2);
    }
    det.append(corpo);
    wrap.append(det);
    return wrap;
  }

  function renderAprovacao(it) {
    const box = el('div', 'aprovar');
    const label = it.label || String(it.name || '').replace(/^mcp__ha__/, '');
    box.append(el('div', 'q', `O Claude quer: ${esc(label)}`));
    const r = resumoInput(it.name, it.input);
    if (r) box.append(el('div', 'resumo', r));
    const det = el('details');
    det.append(el('summary', null, 'Ver detalhes'));
    const pre = el('pre');
    pre.textContent = `${it.name}\n${pretty(it.input)}`;
    det.append(pre);
    box.append(det);
    const bt = el('div', 'botoes');
    const mk = (txt, cls, decisao) => {
      const b = el('button', cls, esc(txt));
      b.type = 'button';
      b.addEventListener('click', () => {
        bt.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        if (!wsSend({ t: 'aprovar', conv: S.convId, id: it.id, decisao })) {
          toastErro('Sem ligação à app. Tenta de novo.');
          bt.querySelectorAll('button').forEach((x) => { x.disabled = false; });
        }
      });
      return b;
    };
    bt.append(mk('Permitir', 'btn-primary', 'permitir'), mk('Recusar', 'btn-ghost', 'recusar'), mk('Permitir tudo neste pedido', 'btn-ghost', 'sempre'));
    box.append(bt);
    return box;
  }

  function updateTyping() {
    const box = $('#mensagens');
    let t = $('#typing');
    const running = Boolean(S.conv && S.running.has(S.conv.id));
    const items = S.conv ? S.conv.items : [];
    const last = items[items.length - 1];
    const streaming = last && last.type === 'texto' && !last.final;
    const waiting = items.some((x) => x.type === 'ferramenta' && x.aprovacao === 'pendente');
    const show = running && !streaming && !waiting;
    if (show && !t) {
      t = el('div', 'a-escrever', '<i></i><i></i><i></i>');
      t.id = 'typing';
      t.setAttribute('aria-label', 'O Claude está a trabalhar');
      box.append(t);
    } else if (!show && t) {
      t.remove();
    } else if (show && t && t !== box.lastElementChild) {
      box.append(t);
    }
  }

  function estaPertoDoFim() {
    const c = $('#conversa');
    return c.scrollHeight - c.scrollTop - c.clientHeight < 140;
  }
  function scrollFim(instant) {
    const c = $('#conversa');
    if (instant) {
      c.style.scrollBehavior = 'auto';
      c.scrollTop = c.scrollHeight;
      c.style.scrollBehavior = '';
    } else c.scrollTop = c.scrollHeight;
  }

  // ---------------- compositor ----------------
  const entrada = $('#entrada');
  function autosize() {
    entrada.style.height = 'auto';
    entrada.style.height = `${Math.min(entrada.scrollHeight, window.innerHeight * 0.4)}px`;
  }
  function updateComposer() {
    const running = Boolean(S.convId && S.running.has(S.convId));
    $('#btn-enviar').hidden = running;
    $('#btn-parar').hidden = !running;
    $('#btn-enviar').disabled = !entrada.value.trim();
  }
  function enviar(texto) {
    const t = (texto ?? entrada.value).trim();
    if (!t) return;
    if (S.convId && S.running.has(S.convId)) return;
    const modelo = $('#sel-modelo').value;
    const ok = wsSend({ t: 'enviar', conv: S.convId, texto: t, modelo, ref: ++S.refSeq });
    if (!ok) {
      toastErro('Sem ligação à app. Tenta de novo daqui a pouco.');
      return;
    }
    entrada.value = '';
    autosize();
    updateComposer();
    $('#vazio').hidden = true;
  }
  entrada.addEventListener('input', () => {
    autosize();
    updateComposer();
  });
  const toque = window.matchMedia('(pointer: coarse)').matches;
  entrada.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !toque) {
      e.preventDefault();
      enviar();
    }
  });
  $('#compositor').addEventListener('submit', (e) => {
    e.preventDefault();
    enviar();
  });
  $('#btn-parar').addEventListener('click', () => wsSend({ t: 'parar', conv: S.convId }));
  document.querySelectorAll('.sugestoes .chip').forEach((b) => b.addEventListener('click', () => enviar(b.textContent)));
  $('#sel-modelo').addEventListener('change', (e) => {
    const v = e.target.value;
    if (S.convId) {
      wsSend({ t: 'modelo', conv: S.convId, modelo: v });
      if (S.conv) S.conv.model = v;
    } else S.modeloNovo = v;
  });
  $('#btn-nova').addEventListener('click', novaConversa);

  // ---------------- menu (telemóvel) ----------------
  function fecharMenu() {
    $('#sidebar').classList.remove('aberta');
    $('#scrim').hidden = true;
  }
  $('#btn-menu').addEventListener('click', () => {
    $('#sidebar').classList.add('aberta');
    $('#scrim').hidden = false;
  });
  $('#scrim').addEventListener('click', fecharMenu);

  // ---------------- avisos ----------------
  const banners = new Map();
  function setBanner(key, b) {
    if (b) banners.set(key, b); else banners.delete(key);
    const box = $('#avisos');
    box.innerHTML = '';
    for (const [, v] of banners) {
      const d = el('div', `banner${v.tipo === 'erro' ? ' erro' : ''}`);
      d.append(el('span', null, esc(v.texto)));
      if (v.acao) {
        const btn = el('button', 'btn-ghost', esc(v.acao.texto));
        btn.type = 'button';
        btn.addEventListener('click', v.acao.fn);
        d.append(btn);
      }
      box.append(d);
    }
  }
  let toastTimer = null;
  function toastErro(texto) {
    setBanner('toast', { tipo: 'erro', texto });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setBanner('toast', null), 6000);
  }

  async function loadEstado(forcar) {
    try {
      const e = await api(`api/estado${forcar ? '?forcar=1' : ''}`);
      S.estado = e;
      const conta = e.conta || {};
      setBanner('conta', conta.loggedIn || conta.viaOpcao ? null : {
        texto: 'A app ainda não tem sessão iniciada na tua conta Claude.',
        acao: { texto: 'Iniciar sessão', fn: () => abrirDefinicoes('conta') },
      });
      let mcp = null;
      if (!e.mcp.configurado) mcp = { tipo: 'erro', texto: 'Falta o URL do servidor ha-mcp nas opções da app (Definições → Apps → Claude Chat → Configuração).' };
      else if (!e.mcp.ok) mcp = { tipo: 'erro', texto: `Não consigo ligar ao ha-mcp: ${e.mcp.error || 'erro desconhecido'}.`, acao: { texto: 'Tentar de novo', fn: () => loadEstado(true) } };
      else if (e.mcp.readOnlyMode) mcp = { texto: 'O ha-mcp está em modo só de leitura: o Claude consegue consultar a casa, mas não alterar nada.' };
      setBanner('mcp', mcp);
      if (!S.conv) renderTopo();
      return e;
    } catch (err) {
      console.warn(err);
      return null;
    }
  }

  // ---------------- definições ----------------
  const dlg = $('#dlg');
  function mostrarTab(tab) {
    dlg.querySelectorAll('.tab').forEach((t) => t.classList.toggle('ativo', t.dataset.tab === tab));
    dlg.querySelectorAll('.painel').forEach((p) => { p.hidden = p.dataset.painel !== tab; });
  }
  dlg.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => mostrarTab(t.dataset.tab)));

  function renderConta() {
    const c = S.estado?.conta || {};
    const linha = $('#conta-estado');
    if (c.loggedIn) {
      linha.innerHTML = `<span class="ponto ok"></span> Sessão iniciada na conta Claude${c.email ? ` (${esc(c.email)})` : ''}`;
    } else if (c.viaOpcao) {
      linha.innerHTML = `<span class="ponto ok"></span> A usar ${esc(c.viaOpcao)}`;
    } else {
      linha.innerHTML = '<span class="ponto mal"></span> Sem sessão iniciada';
    }
    $('#btn-login').hidden = Boolean(c.loggedIn);
    $('#btn-logout').hidden = !c.loggedIn;
  }

  function renderSobre() {
    const e = S.estado;
    if (!e) return;
    const m = e.mcp || {};
    const mcpTxt = !m.configurado ? 'não configurado' : m.ok ? `ligado (${m.tools} ferramentas)${m.readOnlyMode ? ' — só de leitura' : ''}` : `erro: ${m.error || '?'}`;
    $('#sobre').innerHTML = `<dl class="tabela-estado">
      <dt>Versão</dt><dd>${esc(e.versao)}</dd>
      <dt>Home Assistant (ha-mcp)</dt><dd><span class="ponto ${!m.configurado || !m.ok ? 'mal' : m.readOnlyMode ? 'meio' : 'ok'}" style="display:inline-block;margin-right:6px"></span>${esc(mcpTxt)}</dd>
      <dt>Modelo por omissão</dt><dd>${esc(e.modelo)}</dd>
      <dt>Modelo do Assist</dt><dd>${esc(e.modelo_assist || 'haiku')}</dd>
      <dt>Confirmar alterações</dt><dd>${e.confirmar ? 'sim' : 'não'}</dd>
    </dl>
    <div class="assist-bloco">
      <h3>Assist do Home Assistant</h3>
      <p class="ajuda">Para o Assist (janela de conversa e voz) responder por esta app, instala a integração <b>Claude Chat</b> e usa estes dados:</p>
      <dl class="tabela-estado" id="assist-dados"><dt>URL</dt><dd>…</dd><dt>Token</dt><dd>…</dd></dl>
    </div>`;
    loadAssistInfo();
  }

  async function loadAssistInfo() {
    try {
      const r = await api('api/assist/token');
      const box = $('#assist-dados');
      if (!box) return;
      box.innerHTML = '';
      const linha = (rot, valor, segredo) => {
        box.append(el('dt', null, esc(rot)));
        const dd = el('dd', 'mono');
        const span = el('span');
        span.textContent = segredo ? '•'.repeat(16) : valor;
        dd.append(span, ' ');
        if (segredo) {
          const ver = el('button', 'btn-link', 'mostrar');
          ver.type = 'button';
          ver.addEventListener('click', () => {
            const vis = span.textContent === valor;
            span.textContent = vis ? '•'.repeat(16) : valor;
            ver.textContent = vis ? 'mostrar' : 'esconder';
          });
          dd.append(ver, ' ');
        }
        const cop = el('button', 'btn-link', 'copiar');
        cop.type = 'button';
        cop.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(valor);
            cop.textContent = 'copiado';
          } catch {
            span.textContent = valor;
            cop.textContent = 'seleciona e copia';
          }
          setTimeout(() => { cop.textContent = 'copiar'; }, 2000);
        });
        dd.append(cop);
        box.append(dd);
      };
      linha('URL', r.url, false);
      linha('Token', r.token, true);
    } catch (e) {
      console.warn(e);
    }
  }

  async function abrirDefinicoes(tab = 'conta') {
    mostrarTab(tab);
    $('#login-msg').textContent = '';
    $('#instr-msg').textContent = '';
    if (!dlg.open) dlg.showModal();
    fecharMenu();
    renderConta();
    renderSobre();
    await loadEstado();
    renderConta();
    renderSobre();
    try {
      const r = await api('api/instrucoes');
      $('#instrucoes').value = r.texto;
      $('#instr-caminho').textContent = r.caminho;
    } catch (e) {
      $('#instr-msg').textContent = e.message;
    }
  }
  $('#btn-definicoes').addEventListener('click', () => abrirDefinicoes('conta'));

  function msg(sel, texto, tipo) {
    const m = $(sel);
    m.textContent = texto || '';
    m.className = `msg${tipo ? ` ${tipo}` : ''}`;
  }

  $('#btn-login').addEventListener('click', async () => {
    const b = $('#btn-login');
    b.disabled = true;
    msg('#login-msg', 'A preparar o início de sessão…');
    try {
      const r = await api('api/auth/iniciar', { method: 'POST' });
      if (r.ok) {
        $('#login-link').href = r.url;
        $('#login-passos').hidden = false;
        $('#login-codigo').value = '';
        msg('#login-msg', '');
        $('#login-codigo').focus();
      } else {
        msg('#login-msg', `${r.error || 'Falhou.'} ${r.detalhe || ''}`, 'erro');
      }
    } catch (e) {
      msg('#login-msg', e.message, 'erro');
    } finally {
      b.disabled = false;
    }
  });

  $('#btn-login-codigo').addEventListener('click', async () => {
    const b = $('#btn-login-codigo');
    const codigo = $('#login-codigo').value.trim();
    if (!codigo) return;
    b.disabled = true;
    msg('#login-msg', 'A confirmar o código…');
    try {
      const r = await api('api/auth/codigo', { method: 'POST', body: { codigo } });
      if (r.ok) {
        msg('#login-msg', 'Sessão iniciada!', 'ok');
        $('#login-passos').hidden = true;
        await loadEstado(true);
        renderConta();
      } else {
        msg('#login-msg', `${r.error || 'Falhou.'} ${r.detalhe || ''}`.trim(), 'erro');
      }
    } catch (e) {
      msg('#login-msg', e.message, 'erro');
    } finally {
      b.disabled = false;
    }
  });

  $('#btn-logout').addEventListener('click', async () => {
    if (!window.confirm('Terminar a sessão da conta Claude nesta app?')) return;
    try {
      await api('api/auth/sair', { method: 'POST' });
      await loadEstado(true);
      renderConta();
      msg('#login-msg', 'Sessão terminada.');
    } catch (e) {
      msg('#login-msg', e.message, 'erro');
    }
  });

  $('#btn-instr-guardar').addEventListener('click', async () => {
    try {
      await api('api/instrucoes', { method: 'PUT', body: { texto: $('#instrucoes').value } });
      msg('#instr-msg', 'Guardado. Vale a partir da próxima mensagem.', 'ok');
    } catch (e) {
      msg('#instr-msg', e.message, 'erro');
    }
  });

  $('#btn-testar').addEventListener('click', async () => {
    $('#sobre').innerHTML = '<p class="ajuda">A testar…</p>';
    await loadEstado(true);
    renderSobre();
  });

  // ---------------- arranque ----------------
  (async () => {
    await loadEstado();
    const last = store.get('claude-chat-conv');
    connect();
    await loadLista();
    if (last) abrirConversa(last); else novaConversa();
    setInterval(() => loadEstado(), 5 * 60 * 1000);
  })();
})();

// Claude Chat for Home Assistant — server (ingress on port 8099).
// Created by AI (Claude) for the ha-claude-chat project.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { DEV, IDIOMAS, INSTR_FILE, MODELOS, PORT, VERSION, checkAssistToken, ensureDirs, getAssistToken, loadOptions, log } from './lib/config.mjs';
import { resolveLang } from './lib/i18n.mjs';
import { deleteConv, listConvs, saveConv } from './lib/store.mjs';
import { ChatManager, ensureInstructions, readInstructions, writeInstructions } from './lib/agent.mjs';
import { mcpStatus, refreshToolAnnotations } from './lib/permissions.mjs';
import { authStatus, loginCode, loginStart, logout } from './lib/auth.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const VENDOR = {
  'marked.umd.js': path.join(ROOT, 'node_modules/marked/lib/marked.umd.js'),
  'purify.min.js': path.join(ROOT, 'node_modules/dompurify/dist/purify.min.js'),
};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
// Só o proxy de ingress do Supervisor pode falar com a app.
const INGRESS_IP = '172.30.32.2';

ensureDirs();
getAssistToken();

// ---------------- WebSocket / difusão ----------------
const clients = new Set();
function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}
function broadcast(msg, convId) {
  for (const ws of clients) {
    if (convId == null || msg.t === 'a_correr' || ws.viewing === convId) send(ws, msg);
  }
}
const chat = new ChatManager({ broadcast });

let authCache = { at: 0, value: null };
async function cachedAuth(force = false) {
  if (force || !authCache.value || Date.now() - authCache.at > 30000) {
    authCache = { at: Date.now(), value: await authStatus() };
  }
  return authCache.value;
}

// ---------------- HTTP ----------------
function allowed(req) {
  if (DEV) return true;
  const ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  return ip === INGRESS_IP || ip === '127.0.0.1' || ip === '::1';
}

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('pedido demasiado grande'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

function serveFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('não encontrado');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

async function api(req, res, p, url) {
  const opts = loadOptions();
  const m = req.method;

  if (p === 'api/estado' && m === 'GET') {
    const force = url.searchParams.get('forcar') === '1';
    if (opts.mcp_url && (force || !mcpStatus().ok)) await refreshToolAnnotations(opts.mcp_url, { force });
    return json(res, 200, {
      versao: VERSION,
      conta: await cachedAuth(force),
      mcp: { configurado: Boolean(opts.mcp_url), ...mcpStatus() },
      modelo: opts.modelo,
      modelo_assist: opts.modelo_assist,
      idioma: opts.idioma,
      idiomas: IDIOMAS,
      modelos: MODELOS,
      confirmar: opts.confirmar_alteracoes,
      a_correr: chat.runningIds(),
    });
  }

  if (p === 'api/conversas' && m === 'GET') {
    const running = new Set(chat.runningIds());
    return json(res, 200, listConvs().map((c) => ({ ...c, running: running.has(c.id) })));
  }

  let mm = p.match(/^api\/conversas\/([a-f0-9-]{36})$/);
  if (mm) {
    const id = mm[1];
    if (m === 'GET') {
      const s = chat.snapshot(id);
      return s ? json(res, 200, s) : json(res, 404, { erro: 'conversa não encontrada' });
    }
    if (m === 'DELETE') {
      chat.stop(id);
      deleteConv(id);
      broadcast({ t: 'lista_alterada' }, null);
      return json(res, 200, { ok: true });
    }
    if (m === 'PATCH') {
      const body = await readBody(req);
      const conv = chat.getConv(id);
      if (!conv) return json(res, 404, { erro: 'conversa não encontrada' });
      if (typeof body.titulo === 'string' && body.titulo.trim()) conv.title = body.titulo.trim().slice(0, 80);
      if (typeof body.modelo === 'string' && MODELOS.includes(body.modelo)) conv.model = body.modelo;
      if (!chat.isRunning(id)) saveConv(conv);
      broadcast({ t: 'lista_alterada' }, null);
      return json(res, 200, { ok: true });
    }
  }

  // --- Assist do HA (integração "Claude Chat"); autenticado por token ---
  if (p === 'api/assist/ping' && m === 'GET') return json(res, 200, { ok: true, versao: VERSION });
  if (p === 'api/assist' && m === 'POST') {
    const body = await readBody(req);
    const r = await chat.assist(typeof body.conversa === 'string' ? body.conversa : null, body.texto, body.idioma);
    return json(res, 200, { resposta: r.resposta, conversa: body.conversa || null, conversa_app: r.conv });
  }
  if (p === 'api/assist/token' && m === 'GET') {
    return json(res, 200, { token: getAssistToken(), url: `http://${os.hostname()}:${PORT}` });
  }

  if (p === 'api/instrucoes') {
    if (m === 'GET') {
      ensureInstructions(resolveLang(opts.idioma, url.searchParams.get('lang')));
      return json(res, 200, { texto: readInstructions(), caminho: INSTR_FILE });
    }
    if (m === 'PUT') {
      const body = await readBody(req);
      if (typeof body.texto !== 'string') return json(res, 400, { erro: 'falta o texto' });
      writeInstructions(body.texto);
      return json(res, 200, { ok: true });
    }
  }

  if (p === 'api/auth/iniciar' && m === 'POST') return json(res, 200, await loginStart());
  if (p === 'api/auth/codigo' && m === 'POST') {
    const body = await readBody(req);
    const r = await loginCode(body.codigo);
    await cachedAuth(true);
    return json(res, 200, r);
  }
  if (p === 'api/auth/sair' && m === 'POST') {
    const r = await logout();
    await cachedAuth(true);
    return json(res, 200, r);
  }

  return json(res, 404, { erro: 'não encontrado' });
}

const ASSIST_PATHS = new Set(['api/assist', 'api/assist/ping']);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/^\/+/, '');
  // O Assist chega diretamente do HA (rede interna), com token; o resto só pelo ingress.
  const ok = ASSIST_PATHS.has(p) ? checkAssistToken(req.headers.authorization) : allowed(req);
  if (!ok) {
    res.writeHead(ASSIST_PATHS.has(p) ? 401 : 403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ erro: ASSIST_PATHS.has(p) ? 'token inválido' : 'acesso só através do Home Assistant' }));
    return;
  }
  try {
    if (p.startsWith('api/')) return await api(req, res, p, url);
    if (p.startsWith('vendor/')) {
      const f = VENDOR[p.slice(7)];
      if (f) return serveFile(res, f);
    }
    const target = p === '' ? 'index.html' : p;
    const file = path.normalize(path.join(PUBLIC, target));
    if (!file.startsWith(PUBLIC + path.sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    return serveFile(res, file);
  } catch (e) {
    log('erro HTTP:', e.message);
    return json(res, 500, { erro: e.message });
  }
});

const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (!allowed(req) || !p.endsWith('/ws')) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
  ws.viewing = null;
  ws.alive = true;
  clients.add(ws);
  send(ws, { t: 'ola', versao: VERSION, a_correr: chat.runningIds() });
  ws.on('pong', () => {
    ws.alive = true;
  });
  ws.on('close', () => clients.delete(ws));
  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    try {
      switch (msg.t) {
        case 'abrir': {
          ws.viewing = msg.conv || null;
          const snap = msg.conv ? chat.snapshot(msg.conv) : null;
          send(ws, { t: 'conversa', conv: snap });
          break;
        }
        case 'enviar': {
          const id = await chat.send(msg.conv || null, msg.texto, msg.modelo, msg.lang);
          ws.viewing = id;
          send(ws, { t: 'enviado', ref: msg.ref, conv: id });
          if (!msg.conv) send(ws, { t: 'conversa', conv: chat.snapshot(id) });
          break;
        }
        case 'parar':
          chat.stop(msg.conv);
          break;
        case 'aprovar':
          chat.approve(msg.conv, msg.id, msg.decisao);
          break;
        case 'modelo':
          if (MODELOS.includes(msg.modelo)) chat.setModel(msg.conv, msg.modelo);
          break;
        default:
          break;
      }
    } catch (e) {
      send(ws, { t: 'erro', ref: msg.ref, texto: e.message });
    }
  });
});

setInterval(() => {
  for (const ws of clients) {
    if (!ws.alive) {
      ws.terminate();
      clients.delete(ws);
      continue;
    }
    ws.alive = false;
    try {
      ws.ping();
    } catch {
      // ignora
    }
  }
}, 30000);

server.listen(PORT, () => {
  const opts = loadOptions();
  log(`Claude Chat ${VERSION} a ouvir na porta ${PORT}${DEV ? ' (modo de desenvolvimento)' : ''}`);
  log(`modelo por omissão: ${opts.modelo}; modelo do Assist: ${opts.modelo_assist}; confirmar alterações: ${opts.confirmar_alteracoes}`);
  if (!opts.mcp_url) log('AVISO: falta o URL do servidor ha-mcp nas opções da app.');
  else refreshToolAnnotations(opts.mcp_url).catch(() => {});
  cachedAuth(true).then((a) => log('conta Claude:', a.loggedIn ? `sessão iniciada (${a.method})` : a.viaOpcao || 'sem sessão iniciada'));
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    log('a terminar…');
    for (const id of chat.runningIds()) chat.stop(id);
    setTimeout(() => process.exit(0), 1500);
  });
}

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
import { MAX_UPLOAD, cleanupUnused, deleteAnexo, getAnexo, publicMeta, readAnexo, saveAnexo } from './lib/anexos.mjs';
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
// Supervisor ingress proxy (admins only). The integration panel comes from HA Core with the app token.
const INGRESS_IP = '172.30.32.2';

ensureDirs();
getAssistToken();

// ---------------- users ----------------
function safeDecode(v) {
  try {
    return decodeURIComponent(String(v || ''));
  } catch {
    return String(v || '');
  }
}

function fromIngress(req) {
  const ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  return ip === INGRESS_IP || ip === '127.0.0.1' || ip === '::1';
}

/** The Home Assistant user behind a request, or null when it is not allowed. */
function userFromRequest(req) {
  const h = req.headers;
  if (h.authorization && checkAssistToken(h.authorization)) {
    // Integration panel or Assist: HA Core tells us who the user is.
    if (!h['x-claude-chat-user-id']) return null;
    return { id: String(h['x-claude-chat-user-id']), name: safeDecode(h['x-claude-chat-user-name']), admin: h['x-claude-chat-user-admin'] === '1', via: 'panel' };
  }
  if (fromIngress(req)) {
    // Supervisor ingress is only open to administrators and names the user.
    return { id: String(h['x-remote-user-id'] || 'admin'), name: safeDecode(h['x-remote-user-display-name'] || h['x-remote-user-name']), admin: true, via: 'ingress' };
  }
  if (DEV) return { id: 'dev-admin', name: 'Dev', admin: true, via: 'dev' };
  return null;
}

/** Assist requests: the token is required, the user is optional (voice satellites have none). */
function assistUser(req) {
  const h = req.headers;
  if (!h['x-claude-chat-user-id']) return null;
  return { id: String(h['x-claude-chat-user-id']), name: safeDecode(h['x-claude-chat-user-name']), admin: h['x-claude-chat-user-admin'] === '1', via: 'assist' };
}

/** Each user sees their own conversations; administrators also see those without an owner. */
function canSee(user, conv) {
  if (!user || !conv) return false;
  return conv.owner ? conv.owner === user.id : user.admin;
}

// ---------------- WebSocket / broadcast ----------------
const clients = new Set();
function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}
function broadcast(msg, convId) {
  let conv;
  for (const ws of clients) {
    if (convId == null || ws.viewing === convId) {
      send(ws, msg);
    } else if (msg.t === 'a_correr') {
      conv = conv || chat.getConv(convId);
      if (canSee(ws.user, conv)) send(ws, msg);
    }
  }
}
function visibleRunning(user) {
  return chat.runningIds().filter((id) => canSee(user, chat.getConv(id)));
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
        reject(new Error('request too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('too_big'), { code: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function canSeeAnexo(user, meta) {
  if (!user || !meta) return false;
  return meta.owner ? meta.owner === user.id : user.admin;
}

function serveFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

async function api(req, res, p, url, user) {
  const opts = loadOptions();
  const m = req.method;
  const adminOnly = () => json(res, 403, { erro: 'admin only' });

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
      a_correr: visibleRunning(user),
      utilizador: { nome: user.name, admin: user.admin, via: user.via },
    });
  }

  if (p === 'api/conversas' && m === 'GET') {
    const running = new Set(chat.runningIds());
    return json(res, 200, listConvs().filter((c) => canSee(user, c)).map((c) => ({ ...c, running: running.has(c.id) })));
  }

  let mm = p.match(/^api\/conversas\/([a-f0-9-]{36})$/);
  if (mm) {
    const id = mm[1];
    if (!canSee(user, chat.getConv(id))) return json(res, 404, { erro: 'conversation not found' });
    if (m === 'GET') {
      const s = chat.snapshot(id);
      return s ? json(res, 200, s) : json(res, 404, { erro: 'conversation not found' });
    }
    if (m === 'DELETE') {
      chat.stop(id);
      for (const it of chat.getConv(id)?.items || []) for (const a of it.anexos || []) deleteAnexo(a.id);
      deleteConv(id);
      broadcast({ t: 'lista_alterada' }, null);
      return json(res, 200, { ok: true });
    }
    if (m === 'PATCH') {
      const body = await readBody(req);
      const conv = chat.getConv(id);
      if (!conv) return json(res, 404, { erro: 'conversation not found' });
      if (typeof body.titulo === 'string' && body.titulo.trim()) conv.title = body.titulo.trim().slice(0, 80);
      if (typeof body.modelo === 'string' && MODELOS.includes(body.modelo)) conv.model = body.modelo;
      if (!chat.isRunning(id)) saveConv(conv);
      broadcast({ t: 'lista_alterada' }, null);
      return json(res, 200, { ok: true });
    }
  }

  // --- attachments ---
  if (p === 'api/anexos' && m === 'POST') {
    let buf;
    try {
      buf = await readRaw(req, MAX_UPLOAD);
    } catch (e) {
      return json(res, e.code || 400, { erro: e.message });
    }
    const r = saveAnexo({
      buf,
      nome: safeDecode(req.headers['x-file-name'] || 'file'),
      tipo: req.headers['content-type'],
      owner: user.id,
    });
    if (r.error) return json(res, r.error === 'too_big' ? 413 : 415, { erro: r.error });
    return json(res, 200, publicMeta(r.meta));
  }
  mm = p.match(/^api\/anexos\/([a-f0-9]{32})$/);
  if (mm && m === 'GET') {
    const meta = getAnexo(mm[1]);
    if (!canSeeAnexo(user, meta)) return json(res, 404, { erro: 'not found' });
    const type = meta.kind === 'text' ? 'text/plain; charset=utf-8' : meta.tipo;
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(meta.nome)}`,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.end(readAnexo(meta.id));
  }

  if (p === 'api/assist/token' && m === 'GET') {
    if (!user.admin) return adminOnly();
    return json(res, 200, { token: getAssistToken(), url: `http://${os.hostname()}:${PORT}` });
  }

  if ((p === 'api/instrucoes' || p.startsWith('api/auth/')) && !user.admin) return adminOnly();

  if (p === 'api/instrucoes') {
    if (m === 'GET') {
      ensureInstructions(resolveLang(opts.idioma, url.searchParams.get('lang')));
      return json(res, 200, { texto: readInstructions(), caminho: INSTR_FILE });
    }
    if (m === 'PUT') {
      const body = await readBody(req);
      if (typeof body.texto !== 'string') return json(res, 400, { erro: 'missing text' });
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

  return json(res, 404, { erro: 'not found' });
}

// Assist from the HA integration: authenticated by the app token only.
async function assistApi(req, res, p) {
  if (!checkAssistToken(req.headers.authorization)) return json(res, 401, { erro: 'invalid token' });
  if (p === 'api/assist/ping' && req.method === 'GET') return json(res, 200, { ok: true, versao: VERSION });
  if (p === 'api/assist' && req.method === 'POST') {
    const body = await readBody(req);
    const r = await chat.assist(typeof body.conversa === 'string' ? body.conversa : null, body.texto, body.idioma, assistUser(req));
    return json(res, 200, { resposta: r.resposta, conversa: body.conversa || null, conversa_app: r.conv });
  }
  return json(res, 404, { erro: 'not found' });
}

const ASSIST_PATHS = new Set(['api/assist', 'api/assist/ping']);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/^\/+/, '');
  try {
    if (ASSIST_PATHS.has(p)) return await assistApi(req, res, p);
    const user = userFromRequest(req);
    if (!user) return json(res, 403, { erro: 'access only through Home Assistant' });
    if (p.startsWith('api/')) return await api(req, res, p, url, user);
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
    log('HTTP error:', e.message);
    return json(res, 500, { erro: e.message });
  }
});

const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  const p = new URL(req.url, 'http://x').pathname;
  const user = userFromRequest(req);
  if (!user || !p.endsWith('/ws')) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.user = user;
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (ws) => {
  ws.viewing = null;
  ws.alive = true;
  clients.add(ws);
  send(ws, { t: 'ola', versao: VERSION, a_correr: visibleRunning(ws.user) });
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
      // Conversations of other users are invisible: treat them as missing.
      if (msg.conv && !canSee(ws.user, chat.getConv(msg.conv))) {
        if (msg.t === 'abrir') send(ws, { t: 'conversa', conv: null });
        return;
      }
      switch (msg.t) {
        case 'abrir': {
          ws.viewing = msg.conv || null;
          const snap = msg.conv ? chat.snapshot(msg.conv) : null;
          send(ws, { t: 'conversa', conv: snap });
          break;
        }
        case 'enviar': {
          const anexos = (Array.isArray(msg.anexos) ? msg.anexos : []).slice(0, 10)
            .map((a) => getAnexo(a))
            .filter((meta) => canSeeAnexo(ws.user, meta));
          const id = await chat.send(msg.conv || null, msg.texto, msg.modelo, msg.lang, ws.user, anexos);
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

cleanupUnused();
setInterval(() => cleanupUnused(), 6 * 3600 * 1000);

server.listen(PORT, () => {
  const opts = loadOptions();
  log(`Claude Chat ${VERSION} listening on port ${PORT}${DEV ? ' (development mode)' : ''}`);
  log(`default model: ${opts.modelo}; Assist model: ${opts.modelo_assist}; language: ${opts.idioma}; confirm changes: ${opts.confirmar_alteracoes}`);
  if (!opts.mcp_url) log('WARNING: the ha-mcp server URL (mcp_url) is missing in the app options.');
  else refreshToolAnnotations(opts.mcp_url).catch(() => {});
  cachedAuth(true).then((a) => log('Claude account:', a.loggedIn ? `signed in (${a.method})` : a.viaOpcao || 'not signed in'));
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    log('stopping…');
    for (const id of chat.runningIds()) chat.stop(id);
    setTimeout(() => process.exit(0), 1500);
  });
}

// Sign-in with the user's Claude account (subscription), done inside the app.
// Runs "claude auth login" in a pseudo-terminal (`script` command), shows the
// authorisation link in the interface and sends the code the user pastes.
// Created by AI (Claude) for the ha-claude-chat project.
import { spawn, execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { loadOptions, log } from './config.mjs';

const require = createRequire(import.meta.url);

export function claudeBin() {
  const arch = process.arch;
  for (const c of [
    `@anthropic-ai/claude-agent-sdk-linux-${arch}/claude`,
    `@anthropic-ai/claude-agent-sdk-linux-${arch}-musl/claude`,
  ]) {
    try {
      return require.resolve(c);
    } catch {
      // try the next one
    }
  }
  return 'claude';
}

function stripAnsi(s) {
  return s
    .replace(/\x1b\]8;[^\x07\x1b]*(\x07|\x1b\\)/g, '') // OSC 8 hyperlinks
    .replace(/\x1b\][^\x07]*\x07/g, '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\r/g, '');
}

export function authStatus() {
  const opts = loadOptions();
  return new Promise((resolve) => {
    execFile(claudeBin(), ['auth', 'status', '--json'], { timeout: 20000, env: process.env }, (err, stdout) => {
      let st = { loggedIn: false, authMethod: 'none' };
      try {
        st = JSON.parse(stdout);
      } catch {
        if (err) st.error = String(err.message || err);
      }
      const out = {
        loggedIn: Boolean(st.loggedIn),
        method: st.authMethod || 'none',
        email: st.email || st.account?.email || null,
        expires: st.loginExpiresAt || null,
        viaOption: null,
      };
      if (opts.anthropic_api_key) out.viaOption = 'api_key';
      else if (opts.claude_token) out.viaOption = 'token';
      resolve(out);
    });
  });
}

let login = null; // { proc, output, url, done, ok }

export function loginStart() {
  if (login && !login.done) {
    try { login.proc.kill('SIGTERM'); } catch { /* already ended */ }
  }
  const cmd = `${claudeBin()} auth login --claudeai`;
  const proc = spawn('script', ['-qfec', cmd, '/dev/null'], {
    env: { ...process.env, TERM: 'xterm-256color', BROWSER: 'false' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const state = { proc, output: '', url: null, done: false, ok: false, code: null };
  login = state;
  const onData = (d) => {
    state.output += stripAnsi(d.toString());
    if (!state.url) {
      const m = state.output.match(/https:\/\/claude\.(ai|com)\/[^\s"'<>]+/);
      if (m) state.url = m[0];
    }
  };
  proc.stdout.on('data', onData);
  proc.stderr.on('data', onData);
  proc.on('close', (code) => {
    state.done = true;
    state.code = code;
    state.ok = code === 0;
    log('sign-in process ended with code', code);
  });
  proc.on('error', (e) => {
    state.done = true;
    state.output += `\n${e.message}`;
  });
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => {
      if (state.url) return resolve({ ok: true, url: state.url });
      if (state.done || Date.now() - t0 > 25000) {
        return resolve({ ok: false, error: 'auth_no_link', detail: state.output.slice(-800) });
      }
      setTimeout(tick, 250);
    };
    tick();
  });
}

export function loginCode(code) {
  const state = login;
  if (!state || state.done) return Promise.resolve({ ok: false, error: 'auth_expired' });
  const clean = String(code || '').trim();
  if (!clean) return Promise.resolve({ ok: false, error: 'auth_empty_code' });
  const before = state.output.length;
  state.proc.stdin.write(`${clean}\r`);
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = async () => {
      if (state.done) {
        const st = await authStatus();
        return resolve({ ok: st.loggedIn, error: st.loggedIn ? null : 'auth_code_rejected', detail: state.output.slice(before).slice(-800) });
      }
      if (Date.now() - t0 > 45000) {
        const st = await authStatus();
        if (st.loggedIn) {
          try { state.proc.kill('SIGTERM'); } catch { /* ignore */ }
          return resolve({ ok: true });
        }
        return resolve({ ok: false, error: 'auth_no_reply', detail: state.output.slice(before).slice(-800) });
      }
      setTimeout(tick, 300);
    };
    tick();
  });
}

export function logout() {
  return new Promise((resolve) => {
    execFile(claudeBin(), ['auth', 'logout'], { timeout: 20000, env: process.env }, (err, stdout, stderr) => {
      resolve({ ok: !err, detail: stripAnsi(`${stdout}${stderr}`).trim() });
    });
  });
}

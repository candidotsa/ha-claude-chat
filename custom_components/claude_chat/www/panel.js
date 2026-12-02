// Claude Chat sidebar panel for every Home Assistant user.
// Asks Home Assistant for a session and shows the app inside an iframe.
// Created by AI (Claude) for the ha-claude-chat project.
class ClaudeChatPanel extends HTMLElement {
  constructor() {
    super();
    this._started = false;
    this._onMessage = this._onMessage.bind(this);
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._started) {
      this._started = true;
      this._render();
      this._load();
    }
  }

  set narrow(_value) {}

  set panel(_value) {}

  connectedCallback() {
    window.addEventListener('message', this._onMessage);
  }

  disconnectedCallback() {
    window.removeEventListener('message', this._onMessage);
  }

  _render() {
    // Home Assistant does not give custom panels a fixed height, so take the full
    // viewport height ourselves (custom panels have no HA toolbar above them).
    this.style.display = 'block';
    this.style.height = '100vh';
    this.style.height = '100dvh';
    this.innerHTML = `
      <style>
        claude-chat-panel .wrap { position: relative; width: 100%; height: 100vh; height: 100dvh; overflow: hidden; background: var(--primary-background-color); }
        claude-chat-panel iframe { border: 0; width: 100%; height: 100%; display: block; }
        claude-chat-panel .msg { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
          padding: 24px; text-align: center; color: var(--primary-text-color); font-family: var(--paper-font-body1_-_font-family, sans-serif); }
      </style>
      <div class="wrap"><div class="msg">…</div></div>`;
    this._wrap = this.querySelector('.wrap');
  }

  async _load() {
    const msg = this.querySelector('.msg');
    try {
      const r = await this._hass.callApi('GET', 'claude_chat/session');
      let frame = this.querySelector('iframe');
      if (!frame) {
        frame = document.createElement('iframe');
        frame.setAttribute('allow', 'clipboard-write');
        this._wrap.appendChild(frame);
      }
      frame.src = r.url;
      this._frame = frame;
      if (msg) msg.remove();
    } catch (e) {
      if (msg) msg.textContent = `Claude Chat: ${e && e.message ? e.message : e}`;
    }
  }

  _onMessage(ev) {
    if (!this._frame || ev.source !== this._frame.contentWindow) return;
    const type = ev.data && ev.data.type;
    if (type === 'claude-chat:ha-menu') {
      this.dispatchEvent(new Event('hass-toggle-menu', { bubbles: true, composed: true }));
    } else if (type === 'claude-chat:reauth') {
      const now = Date.now();
      if (this._lastReauth && now - this._lastReauth < 15000) return;
      this._lastReauth = now;
      this._load();
    }
  }
}

if (!customElements.get('claude-chat-panel')) customElements.define('claude-chat-panel', ClaudeChatPanel);

# Claude Chat for Home Assistant

[Português](README.pt.md)

A Home Assistant app (add-on) that puts a chat with Claude in your sidebar, plus an
integration that lets **Assist** (the HA conversation dialog and voice assistants) answer
through it. Claude reads and controls your home through the
[ha-mcp](https://github.com/homeassistant-ai/ha-mcp) server, and asks for your confirmation
before changing anything.

> **Beta, community project.** Not an official product of Anthropic or Home Assistant, and not
> affiliated with either.

![Claude Chat](claude_chat/logo.png)

## Screenshots

<p>
  <img src="images/chat.png" alt="A conversation listing the lights that are on" width="49%">
  <img src="images/confirm.png" alt="Confirmation card before turning off a light" width="49%">
</p>
<p>
  <img src="images/settings.png" alt="Settings, Connection tab with the Assist details" width="49%">
  <img src="images/phone-pt.png" alt="Phone layout with the interface in Portuguese" width="24%">
</p>

<sub>The screenshots use made-up home data.</sub>

## Features

- Chat in the HA sidebar, on desktop and in the Companion app, with streamed answers.
- Full access to Home Assistant through ha-mcp: states, history, automations, scripts,
  scenes, dashboards, helpers, integrations…
- **Confirmation card** for every action that changes your home (Allow / Decline / Allow
  everything in this request). Lookups run on their own.
- **Assist integration**: the HA conversation dialog and voice pipelines can use Claude Chat
  as their conversation agent, with short spoken-style answers. Through Assist, Claude only
  controls devices; configuration changes, unlocking and disarming stay in the app.
- **Photos, PDFs and text files** as attachments (paperclip, paste or drag and drop; camera on
  the phone).
- Conversation history and model choice (Opus, Sonnet, Haiku) per conversation.
- An **instructions and memory** file that Claude always reads and updates when you ask it to
  remember or forget something.
- Sign in with your **Claude subscription** inside the app, or use an API key.
- Interface in **English and Portuguese**; Claude answers in your Home Assistant language.
- **For the whole household**: the integration adds a "Claude" panel for every Home Assistant
  user (app panels are admin-only). Each person has their own conversations; users who are not
  administrators can ask and control devices, but not change configuration.

## Requirements

- Home Assistant OS or Supervised (apps are needed), on `amd64` or `aarch64`.
- The **Home Assistant MCP Server** app ([ha-mcp](https://github.com/homeassistant-ai/ha-mcp)).
  Turn off its *Read Only Mode* if you want Claude to make changes.
- A Claude subscription (Pro or Max) **or** an Anthropic API key. Use through this app counts
  towards your plan's usage limits, and must follow Anthropic's terms.
- About 1 GB of free disk space and ~300 MB of RAM while Claude is answering.

## Installation

### 1. The app

[![Add repository](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fcandidotsa%2Fha-claude-chat)

1. **Settings → Apps → App store → ⋮ → Repositories**, add
   `https://github.com/candidotsa/ha-claude-chat`.
2. Install **Claude Chat**. The first install builds the image on your device and can take
   several minutes.
3. In the app **Configuration**, set `mcp_url` to your ha-mcp address, including its secret
   path, for example `http://172.30.32.1:9583/private_xxxx` (the path is shown in the ha-mcp
   app log). Start the app and turn on **Show in sidebar**.
4. Open **Claude** in the sidebar → **Settings → Account → Sign in**. Open the link, authorise
   with your Claude account and paste the code shown at the end.

### 2. The integration: panel for every user and Assist (optional)

[![Open in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=candidotsa&repository=ha-claude-chat&category=integration)

1. In HACS (Marketplace), add this repository as a custom repository of type
   **Integration**, install **Claude Chat** and restart Home Assistant.
2. **Settings → Devices & services → Add integration → Claude Chat**. Use the URL and token
   shown in the app under **Settings → Connection**.
3. A **Claude** panel now shows in the sidebar for every user. Administrators can turn off
   *Show in sidebar* on the app page, to keep a single entry. The panel title and icon can be
   changed in the integration options; with the
   [Simple Icons](https://github.com/vigonotion/hass-simpleicons) pack you can use `si:claude`.
4. **Settings → Voice assistants**: pick **Claude Chat** as the conversation agent. Keep
   *Prefer handling commands locally* on, so simple commands stay instant.

## Configuration

| Option | Description |
|---|---|
| `mcp_url` | ha-mcp server address with its secret path. |
| `model` | Default model for new conversations: `opus`, `sonnet` or `haiku`. |
| `assist_model` | Model used for Assist (voice). `haiku` is the fastest. |
| `language` | Interface and answer language: `auto` (follows Home Assistant), `en` or `pt`. |
| `confirm_changes` | Ask before Claude changes anything. When off, Assist can also change configuration. |
| `anthropic_api_key` | Optional. Use an API key instead of your subscription (billed separately). |
| `claude_token` | Optional. A long-lived token from `claude setup-token`, instead of signing in. |

Home Assistant shows these options with names and descriptions in your language (English or
Portuguese). Up to version 0.5 the option keys were in Portuguese (`modelo`, `idioma`…); when
you update, the app copies your old values to the new keys on its first start.

## How it works

The app runs a small Node.js server behind Home Assistant ingress. Each message starts the
[Claude Agent SDK](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk) with the
ha-mcp server attached. Read-only tools run on their own; tools that change something go
through a confirmation card in the interface. File access is limited to the app's own config
folder, where the instructions file lives.

The integration (`custom_components/claude_chat`) registers a conversation agent that
forwards each Assist sentence to the app over the internal network, authenticated with a
token. It also adds a sidebar panel for every user: Home Assistant authenticates the user,
and the integration proxies the app's interface, telling the app who the user is and whether
they are an administrator.

## Translations

Everything is written in English, with a Portuguese translation:

| Part | Files |
|---|---|
| App options (Configuration tab) | `claude_chat/translations/<language>.yaml` |
| Integration (setup and options) | `custom_components/claude_chat/translations/<language>.json` (`strings.json` is the English source) |
| Chat interface | the `I18N` table in `claude_chat/app/public/app.js` |
| Messages from the server (errors, Assist) | `claude_chat/app/lib/i18n.mjs` |

To add a language, copy the English entries, translate them and open a pull request.

## Privacy

Conversations and the instructions file are stored in the app (`/data` and
`/addon_configs/<id>_claude_chat`) and are included in Home Assistant backups. Your messages,
and the home data Claude looks up to answer them, are sent to Anthropic to generate the
answers.

## Troubleshooting

- **"Not signed in"**: open Settings → Account and sign in again.
- **"Cannot reach ha-mcp"**: check `mcp_url` (including the `/private_…` path) and that the
  ha-mcp app is running. Use *Test connection* in Settings → Connection.
- **Claude cannot change anything**: turn off *Read Only Mode* in the ha-mcp app and restart it.
- **Assist says it cannot reach the app**: check that the app is running and that the
  integration URL is `http://<app hostname>:8099` as shown in Settings → Connection.

## License

[MIT](LICENSE). Created with the help of AI (Claude).

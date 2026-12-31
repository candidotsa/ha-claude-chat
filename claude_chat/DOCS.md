# Claude Chat

Chat with Claude inside Home Assistant. The app shows up in the sidebar ("Claude") and also
works in the Companion app. Claude looks up and changes your home through the **ha-mcp**
server, and changes ask for your confirmation.

## Before you start

1. Install the **Home Assistant MCP Server** app (ha-mcp) if you do not have it yet.
2. Its log shows the server address with a secret path (`/private_...`). From inside Home
   Assistant the address is `http://172.30.32.1:9583/private_...`.
3. If you want Claude to make changes, turn off *Read Only Mode* in the ha-mcp app.

## Options

| Option | Description |
|---|---|
| `mcp_url` | ha-mcp address, e.g. `http://172.30.32.1:9583/private_xxxx`. |
| `model` | Model for new conversations: `opus`, `sonnet` or `haiku`. You can change it per conversation. |
| `assist_model` | Model used by Home Assistant Assist (voice). `haiku` is the fastest. |
| `language` | Interface and answer language: `auto` (follows Home Assistant), `en` or `pt`. |
| `confirm_changes` | When on, Claude asks before changing anything in Home Assistant. |
| `anthropic_api_key` | Optional. Use an API key instead of your subscription (billed separately). |
| `claude_token` | Optional. A token created with `claude setup-token`, instead of signing in. |

The Configuration tab shows these options translated into your Home Assistant language.
Up to version 0.5 they had Portuguese keys (`modelo`, `idioma`…): after updating, the app copies
your old values to the new keys on its first start, so you do not need to set them again.

## Signing in

Open the app → **Settings** → **Account** → **Sign in**. Open the link, authorise with your
Claude account and paste the code shown at the end. The session is kept by the app.

## Instructions and memory

In **Settings → Instructions and memory** you write what Claude should always know (house
rules, preferences). The text is stored in `/addon_configs/<id>_claude_chat/CLAUDE.md`, which
you can also edit with the File editor. When you ask Claude to remember or forget something,
it updates this file.

## Attachments

Use the paperclip next to the message box, paste an image (Ctrl+V) or drag files into the chat.
Photos (JPEG, PNG, WebP, GIF), PDFs (up to 20 MB) and text files (txt, csv, json, yaml, logs,
up to 512 KB) are supported. Photos are reduced in the browser before upload. Attachments are
stored in the app (`/data/attachments`) and deleted together with their conversation.

## Confirmations

Lookups (states, history, reading automations) run on their own. Actions that change your
home (turning devices on, creating or deleting automations, restarting, etc.) show a card with
**Allow**, **Decline** or **Allow everything in this request**.

## Panel for every user

App panels are only shown to Home Assistant administrators. Install the **Claude Chat**
integration (next section) and it adds a **Claude** panel to the sidebar of every user, also in
the Companion app. Each person has their own conversations. Users who are not administrators
can ask about the home and control devices, but cannot change configuration, unlock locks,
disarm alarms, or change the instructions and the account.

## Using it with Assist (voice)

1. In HACS (Marketplace), add `https://github.com/candidotsa/ha-claude-chat` as a custom
   repository of type **Integration**, install **Claude Chat** and restart Home Assistant.
2. **Settings → Devices & services → Add integration → Claude Chat**, with the URL and token
   shown in the app under **Settings → Connection**.
3. **Settings → Voice assistants**: choose **Claude Chat** as the conversation agent.

Through Assist, Claude only controls devices (turn on/off, adjust, run scripts, activate
scenes). Changing configuration, unlocking locks or disarming alarms stays in the app, where
you confirm. When `confirm_changes` is off, this limit does not apply. Assist
conversations show up in the app history with the "Assist:" prefix.

## Notes

- Conversations are stored in the app (`/data`) and included in Home Assistant backups.
- The app is not connected to claude.ai: it does not see your projects or chats there.
- Each request starts Claude's engine (about 250 MB of RAM while answering).

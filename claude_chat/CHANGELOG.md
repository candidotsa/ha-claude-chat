# Changelog

## 0.6.0

- **English option names, translated in Home Assistant.** The app options are now `model`,
  `assist_model`, `language`, `confirm_changes` and `claude_token` (they were `modelo`,
  `modelo_assist`, `idioma`, `confirmar_alteracoes` and `token_claude`). The Configuration tab
  shows them in your language through the `translations` folder (English and Portuguese).
- Your settings are kept: on its first start the app copies the old values to the new options
  through the Supervisor, and uses them straight away.
- Stored data moved to `/data/conversations` and `/data/attachments`; old conversations and
  attachments are converted when the app starts or opens them.
- The integration's panel options are now `title` and `icon`; existing entries are migrated.
- Code, comments and internal names are in English. The app and the integration still work
  with each other's previous version (0.5), so you can update them in any order.

## 0.5.1

- Integration options to change the title and icon of the sidebar panel. With the
  [Simple Icons](https://github.com/vigonotion/hass-simpleicons) pack installed you can use
  the Claude logo (`si:claude`).

## 0.5.0

- **Attachments**: send photos, PDFs and text files (txt, csv, json, yaml, logs…) with a message,
  using the paperclip button, pasting (Ctrl+V) or dragging them into the chat. On the phone the
  button opens the camera or the gallery.
- Photos are reduced in the browser before upload (up to 1568 px), so they are quick to send.
- Attachments show in the conversation and are deleted with it. Each user only sees their own.

## 0.4.1

- Fix: the panel for every user opened with a very small height, cutting the chat.

## 0.4.0

- **Panel for every Home Assistant user.** App panels are admin-only in Home Assistant, so the
  Claude Chat integration now adds its own "Claude" sidebar panel, visible to all users
  (also in the Companion app). It loads the app through Home Assistant, which tells the app
  who is using it.
- Each user has their own conversations; administrators do not see other users' chats.
- Users who are not administrators can ask about the home and control devices, but cannot
  change configuration, unlock locks, disarm alarms, edit the instructions file or the account.
- Assist passes the speaking user too; voice satellites without a user are treated as
  non-administrators.
- Fix: a typing cursor could stay at the end of an answer.

## 0.3.0

- Interface in English and Portuguese, chosen automatically from Home Assistant (or the
  browser); new `idioma` option to force a language.
- Claude answers in your Home Assistant language (any language, not only Portuguese).
- The instructions file starts from a template in your language.
- Assist answers are cleaned of Markdown before being spoken.
- Documentation in English, MIT licence, automatic image builds and releases on GitHub.

## 0.2.0

- Home Assistant Assist (conversation dialog and voice) can answer through the app, with the
  **Claude Chat** integration (`custom_components/claude_chat` in this repository).
- Assist mode: short, voice-friendly answers and its own model (`modelo_assist`, Haiku by default).
- Through Assist, Claude only controls devices (turn on/off, adjust, scripts and scenes).
  Changing configuration, unlocking locks or disarming alarms stays in the app, with confirmation.
- Assist conversations show up in the app history with the "Assist:" prefix.

## 0.1.0

- First (beta) release: chat with Claude in the Home Assistant sidebar.
- Access to the home through ha-mcp, with confirmation of changes.
- Sign-in with a Claude account inside the app; API key or token as alternatives.
- Conversation history, model choice per conversation and an editable instructions/memory file.

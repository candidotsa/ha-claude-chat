"""Constants for the Claude Chat integration. Created by AI (Claude)."""

DOMAIN = "claude_chat"

CONF_URL = "url"
CONF_TOKEN = "token"

# Internal name of the Claude Chat app (repository candidotsa/ha-claude-chat) on the HA network.
DEFAULT_URL = "http://aca81b57-claude-chat:8099"

# The app has its own limit (100 s); this is only a safety margin.
TIMEOUT = 120

# Sidebar panel for every Home Assistant user (app panels are admin-only).
PANEL_URL = "claude-chat"
CONF_ICON = "icone"
CONF_TITLE = "titulo"
DEFAULT_ICON = "mdi:robot-happy-outline"
DEFAULT_TITLE = "Claude"
PANEL_ELEMENT = "claude-chat-panel"
STATIC_URL = "/claude_chat_files"
UI_URL = "/api/claude_chat/ui"
SESSION_URL = "/api/claude_chat/session"

# A panel session stays valid this long after its last use (seconds).
SESSION_TTL = 7 * 24 * 3600

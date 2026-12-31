"""Claude Chat: Assist conversation agent and a sidebar panel for every user.

Created by AI (Claude) for the ha-claude-chat project.
"""

from __future__ import annotations

import json
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant

from .const import (
    CONF_ICON,
    CONF_TITLE,
    CONF_TOKEN,
    CONF_URL,
    DEFAULT_ICON,
    DEFAULT_TITLE,
    DOMAIN,
    OLD_OPTION_NAMES,
    PANEL_ELEMENT,
    PANEL_URL,
    STATIC_URL,
)
from .http import ClaudeChatSessionView, ClaudeChatUIView

PLATFORMS: list[Platform] = [Platform.CONVERSATION]

_VIEWS_KEY = f"{DOMAIN}_views_registered"


def _version() -> str:
    try:
        return json.loads((Path(__file__).parent / "manifest.json").read_text())["version"]
    except (OSError, ValueError, KeyError):
        return "0"


async def async_migrate_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """1.1 → 1.2: rename the panel options of version 0.5 ("titulo", "icone") to English."""
    if entry.version > 1:
        return False
    if entry.minor_version < 2:
        options = dict(entry.options)
        for key, old in OLD_OPTION_NAMES.items():
            if old in options:
                value = options.pop(old)
                options.setdefault(key, value)
        hass.config_entries.async_update_entry(entry, options=options, minor_version=2)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up the integration from a config entry."""
    hass.data[DOMAIN] = {
        "url": entry.data[CONF_URL].rstrip("/"),
        "token": entry.data[CONF_TOKEN],
        "sessions": hass.data.get(DOMAIN, {}).get("sessions", {}),
    }

    # Views and static files can only be registered once per Home Assistant run.
    if not hass.data.get(_VIEWS_KEY):
        hass.http.register_view(ClaudeChatSessionView(hass))
        hass.http.register_view(ClaudeChatUIView(hass))
        version = await hass.async_add_executor_job(_version)
        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_URL, str(Path(__file__).parent / "www"), False)]
        )
        hass.data[_VIEWS_KEY] = version

    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL,
        webcomponent_name=PANEL_ELEMENT,
        # Title and icon can be changed in the integration options (e.g. "si:claude"
        # with the Simple Icons pack installed).
        sidebar_title=entry.options.get(CONF_TITLE) or DEFAULT_TITLE,
        sidebar_icon=entry.options.get(CONF_ICON) or DEFAULT_ICON,
        module_url=f"{STATIC_URL}/panel.js?v={hass.data[_VIEWS_KEY]}",
        embed_iframe=False,
        require_admin=False,
    )

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload the integration."""
    frontend.async_remove_panel(hass, PANEL_URL, warn_if_unknown=False)
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        hass.data.pop(DOMAIN, None)
    return unloaded

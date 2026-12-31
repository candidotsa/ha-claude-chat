"""Config flow for the Claude Chat integration (app URL and token).

Created by AI (Claude) for the ha-claude-chat project.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import aiohttp

try:  # Home Assistant 2026+ uses probatio; older versions use voluptuous.
    import probatio as vol
except ImportError:  # pragma: no cover
    import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlowWithReload
from homeassistant.core import callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.selector import IconSelector, TextSelector

from .const import CONF_ICON, CONF_TITLE, CONF_TOKEN, CONF_URL, DEFAULT_ICON, DEFAULT_TITLE, DEFAULT_URL, DOMAIN

_LOGGER = logging.getLogger(__name__)


async def _validate(hass, url: str, token: str) -> str | None:
    """Return None if the app answers, otherwise the error key."""
    session = async_get_clientsession(hass)
    try:
        async with asyncio.timeout(10):
            async with session.get(
                f"{url}/api/assist/ping",
                headers={"Authorization": f"Bearer {token}"},
            ) as resp:
                if resp.status == 401:
                    return "invalid_auth"
                if resp.status != 200:
                    return "cannot_connect"
                data = await resp.json(content_type=None)
                return None if data.get("ok") else "cannot_connect"
    except (TimeoutError, aiohttp.ClientError) as err:
        _LOGGER.debug("Claude Chat app not reachable at %s: %s", url, err)
        return "cannot_connect"


class ClaudeChatConfigFlow(ConfigFlow, domain=DOMAIN):
    """Config flow."""

    VERSION = 1
    # 1.2: the panel options were renamed from "titulo"/"icone" to "title"/"icon".
    MINOR_VERSION = 2

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> ClaudeChatOptionsFlow:
        """Options: sidebar panel title and icon."""
        return ClaudeChatOptionsFlow()

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Ask for the app URL and token."""
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()

        errors: dict[str, str] = {}
        if user_input is not None:
            url = user_input[CONF_URL].strip().rstrip("/")
            token = user_input[CONF_TOKEN].strip()
            error = await _validate(self.hass, url, token)
            if error is None:
                return self.async_create_entry(title="Claude Chat", data={CONF_URL: url, CONF_TOKEN: token})
            errors["base"] = error

        defaults = user_input or {}
        schema = vol.Schema(
            {
                vol.Required(CONF_URL, default=defaults.get(CONF_URL, DEFAULT_URL)): str,
                vol.Required(CONF_TOKEN, default=defaults.get(CONF_TOKEN, "")): str,
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)


class ClaudeChatOptionsFlow(OptionsFlowWithReload):
    """Title and icon of the sidebar panel."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(
                data={
                    CONF_TITLE: (user_input.get(CONF_TITLE) or DEFAULT_TITLE).strip(),
                    CONF_ICON: (user_input.get(CONF_ICON) or DEFAULT_ICON).strip(),
                }
            )
        opts = self.config_entry.options
        schema = vol.Schema(
            {
                vol.Optional(CONF_TITLE, default=opts.get(CONF_TITLE, DEFAULT_TITLE)): TextSelector(),
                vol.Optional(CONF_ICON, default=opts.get(CONF_ICON, DEFAULT_ICON)): IconSelector(),
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)

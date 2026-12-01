"""Configuração da integração Claude Chat (URL e token da app).

Criado por IA (Claude) para o projeto ha-claude-chat.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import aiohttp

try:  # Home Assistant 2026+ usa o probatio; versões anteriores o voluptuous.
    import probatio as vol
except ImportError:  # pragma: no cover
    import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .const import CONF_TOKEN, CONF_URL, DEFAULT_URL, DOMAIN

_LOGGER = logging.getLogger(__name__)


async def _validar(hass, url: str, token: str) -> str | None:
    """Devolve None se a app responder, ou a chave do erro."""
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
        _LOGGER.debug("Sem ligação à app Claude Chat em %s: %s", url, err)
        return "cannot_connect"


class ClaudeChatConfigFlow(ConfigFlow, domain=DOMAIN):
    """Fluxo de configuração."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Pede o URL e o token da app."""
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()

        errors: dict[str, str] = {}
        if user_input is not None:
            url = user_input[CONF_URL].strip().rstrip("/")
            token = user_input[CONF_TOKEN].strip()
            erro = await _validar(self.hass, url, token)
            if erro is None:
                return self.async_create_entry(title="Claude Chat", data={CONF_URL: url, CONF_TOKEN: token})
            errors["base"] = erro

        defaults = user_input or {}
        schema = vol.Schema(
            {
                vol.Required(CONF_URL, default=defaults.get(CONF_URL, DEFAULT_URL)): str,
                vol.Required(CONF_TOKEN, default=defaults.get(CONF_TOKEN, "")): str,
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)

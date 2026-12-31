"""Assist conversation agent that answers through the Claude Chat app.

Created by AI (Claude) for the ha-claude-chat project.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Literal

import aiohttp

from homeassistant.components import conversation
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import MATCH_ALL
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo

from .const import CONF_TOKEN, CONF_URL, DOMAIN, TIMEOUT
from .http import user_headers

_LOGGER = logging.getLogger(__name__)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities) -> None:
    """Create the conversation entity."""
    async_add_entities([ClaudeChatConversationEntity(entry)])


class ClaudeChatConversationEntity(conversation.ConversationEntity, conversation.AbstractConversationAgent):
    """Forwards each Assist sentence to the Claude Chat app."""

    _attr_has_entity_name = True
    _attr_name = None
    _attr_supported_features = conversation.ConversationEntityFeature.CONTROL

    def __init__(self, entry: ConfigEntry) -> None:
        self.entry = entry
        self._attr_unique_id = entry.entry_id
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name="Claude Chat",
            manufacturer="candidotsa",
            model="App Claude Chat",
            entry_type=DeviceEntryType.SERVICE,
        )

    @property
    def supported_languages(self) -> list[str] | Literal["*"]:
        """The app answers in any language."""
        return MATCH_ALL

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        conversation.async_set_agent(self.hass, self.entry, self)

    async def async_will_remove_from_hass(self) -> None:
        conversation.async_unset_agent(self.hass, self.entry)
        await super().async_will_remove_from_hass()

    async def _async_handle_message(
        self,
        user_input: conversation.ConversationInput,
        chat_log: conversation.ChatLog,
    ) -> conversation.ConversationResult:
        """Send the sentence to the app and return the answer."""
        user_id = user_input.context.user_id if user_input.context else None
        user = await self.hass.auth.async_get_user(user_id) if user_id else None
        answer = await self._ask(user_input.text, chat_log.conversation_id, user_input.language, user)
        chat_log.async_add_assistant_content_without_tools(
            conversation.AssistantContent(agent_id=user_input.agent_id, content=answer)
        )
        return conversation.async_get_result_from_chat_log(user_input, chat_log)

    async def _ask(self, text: str, conversation_id: str, language: str, user) -> str:
        url = f"{self.entry.data[CONF_URL].rstrip('/')}/api/assist"
        # Who is speaking: voice satellites have no user and are treated as non-admin.
        headers = user_headers(
            self.entry.data[CONF_TOKEN],
            user.id if user else None,
            user.name if user else None,
            bool(user and user.is_admin),
        )
        payload = {"text": text, "conversation_id": conversation_id, "language": language}
        # The app is updated separately: up to version 0.5 it only read the Portuguese field names.
        payload.update({"texto": text, "conversa": conversation_id, "idioma": language})
        session = async_get_clientsession(self.hass)
        try:
            async with asyncio.timeout(TIMEOUT):
                async with session.post(url, json=payload, headers=headers) as resp:
                    data = await resp.json(content_type=None)
                    if resp.status == 401:
                        return "The Claude Chat app token is not valid. Reconfigure the integration."
                    if resp.status != 200:
                        return data.get("error") or data.get("erro") or f"The Claude Chat app returned error {resp.status}."
                    return (data.get("response") or data.get("resposta") or "").strip() or "OK."
        except TimeoutError:
            return "Claude took too long to answer."
        except (aiohttp.ClientError, ValueError) as err:
            _LOGGER.warning("Claude Chat app not reachable: %s", err)
            return "Could not reach the Claude Chat app. Check that it is running."

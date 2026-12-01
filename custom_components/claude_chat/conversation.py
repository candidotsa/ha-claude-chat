"""Agente de conversa do Assist que responde através da app Claude Chat.

Criado por IA (Claude) para o projeto ha-claude-chat.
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

_LOGGER = logging.getLogger(__name__)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities) -> None:
    """Cria a entidade de conversa."""
    async_add_entities([ClaudeChatConversationEntity(entry)])


class ClaudeChatConversationEntity(conversation.ConversationEntity, conversation.AbstractConversationAgent):
    """Encaminha cada frase do Assist para a app Claude Chat."""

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
        """A app responde em qualquer língua (por omissão, português)."""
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
        """Envia a frase para a app e devolve a resposta."""
        texto = await self._perguntar(user_input.text, chat_log.conversation_id, user_input.language)
        chat_log.async_add_assistant_content_without_tools(
            conversation.AssistantContent(agent_id=user_input.agent_id, content=texto)
        )
        return conversation.async_get_result_from_chat_log(user_input, chat_log)

    async def _perguntar(self, texto: str, conversa: str, idioma: str) -> str:
        url = f"{self.entry.data[CONF_URL].rstrip('/')}/api/assist"
        headers = {"Authorization": f"Bearer {self.entry.data[CONF_TOKEN]}"}
        payload = {"texto": texto, "conversa": conversa, "idioma": idioma}
        session = async_get_clientsession(self.hass)
        try:
            async with asyncio.timeout(TIMEOUT):
                async with session.post(url, json=payload, headers=headers) as resp:
                    data = await resp.json(content_type=None)
                    if resp.status == 401:
                        return "O token da app Claude Chat não é válido. Volta a configurar a integração."
                    if resp.status != 200:
                        return data.get("erro") or f"A app Claude Chat devolveu o erro {resp.status}."
                    return (data.get("resposta") or "").strip() or "Feito."
        except TimeoutError:
            return "O Claude demorou demasiado a responder."
        except (aiohttp.ClientError, ValueError) as err:
            _LOGGER.warning("Sem ligação à app Claude Chat: %s", err)
            return "Não consegui falar com a app Claude Chat. Confirma que está a correr."

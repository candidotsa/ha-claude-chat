"""Panel for every Home Assistant user: sessions and a proxy to the Claude Chat app.

App (ingress) panels are only shown to administrators. This integration adds its own
sidebar panel, available to all users. The panel asks for a session (authenticated by
Home Assistant), then loads the app's interface through the proxy below, which adds the
user's identity and the app token to every request.

Created by AI (Claude) for the ha-claude-chat project.
"""

from __future__ import annotations

import asyncio
import logging
import secrets
import time
from urllib.parse import quote

import aiohttp
from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .const import DOMAIN, SESSION_TTL, SESSION_URL, UI_URL

_LOGGER = logging.getLogger(__name__)

# Headers that must not be copied between the two connections.
_HOP_HEADERS = {
    "connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer",
    "trailers", "transfer-encoding", "upgrade", "content-length", "content-encoding", "host",
}


def _data(hass: HomeAssistant) -> dict | None:
    return hass.data.get(DOMAIN)


def user_headers(token: str, user_id: str | None, name: str | None, admin: bool) -> dict[str, str]:
    """Headers that identify the Home Assistant user to the app."""
    headers = {"Authorization": f"Bearer {token}", "X-Claude-Chat-User-Admin": "1" if admin else "0"}
    if user_id:
        headers["X-Claude-Chat-User-Id"] = user_id
        headers["X-Claude-Chat-User-Name"] = quote(name or "", safe="")
    return headers


class ClaudeChatSessionView(HomeAssistantView):
    """Creates a panel session for the logged-in user."""

    url = SESSION_URL
    name = "api:claude_chat:session"
    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def get(self, request: web.Request) -> web.Response:
        data = _data(self.hass)
        if not data:
            return self.json_message("Claude Chat is not configured", 503)
        user = request["hass_user"]
        now = time.monotonic()
        sessions: dict = data["sessions"]
        for key in [k for k, v in sessions.items() if v["exp"] < now]:
            sessions.pop(key, None)
        token = secrets.token_urlsafe(32)
        sessions[token] = {
            "user_id": user.id,
            "name": user.name or "",
            "admin": bool(user.is_admin),
            "exp": now + SESSION_TTL,
        }
        return self.json({"url": f"{UI_URL}/{token}/"})


class ClaudeChatUIView(HomeAssistantView):
    """Proxies the app's interface, API and WebSocket for a panel session."""

    url = UI_URL + "/{token}/{path:.*}"
    name = "api:claude_chat:ui"
    requires_auth = False
    # Attachments (photos, PDFs) go through here too.
    max_body_size = 25 * 1024 * 1024

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def _proxy(self, request: web.Request, token: str, path: str) -> web.StreamResponse:
        data = _data(self.hass)
        session = data["sessions"].get(token) if data else None
        if not session or session["exp"] < time.monotonic():
            return web.json_response({"error": "session expired"}, status=401)
        session["exp"] = time.monotonic() + SESSION_TTL

        headers = user_headers(data["token"], session["user_id"], session["name"], session["admin"])
        target = f"{data['url']}/{path}"
        if request.query_string:
            target += f"?{request.query_string}"

        if request.headers.get("Upgrade", "").lower() == "websocket":
            return await self._websocket(request, target.replace("http", "ws", 1), headers)

        body = await request.read()
        if body and request.headers.get("Content-Type"):
            headers["Content-Type"] = request.headers["Content-Type"]
        if request.headers.get("X-File-Name"):
            headers["X-File-Name"] = request.headers["X-File-Name"]
        client = async_get_clientsession(self.hass)
        try:
            async with client.request(
                request.method,
                target,
                headers=headers,
                data=body or None,
                allow_redirects=False,
                timeout=aiohttp.ClientTimeout(total=300),
            ) as resp:
                content = await resp.read()
                out = {k: v for k, v in resp.headers.items() if k.lower() not in _HOP_HEADERS}
                return web.Response(status=resp.status, body=content, headers=out)
        except (aiohttp.ClientError, TimeoutError) as err:
            _LOGGER.debug("Claude Chat app not reachable: %s", err)
            return web.json_response({"error": "Claude Chat app is not reachable"}, status=502)

    async def _websocket(self, request: web.Request, target: str, headers: dict[str, str]) -> web.StreamResponse:
        server_ws = web.WebSocketResponse(heartbeat=30)
        await server_ws.prepare(request)
        client = async_get_clientsession(self.hass)
        try:
            async with client.ws_connect(target, headers=headers, heartbeat=30) as app_ws:

                async def app_to_browser() -> None:
                    async for msg in app_ws:
                        if msg.type == aiohttp.WSMsgType.TEXT:
                            await server_ws.send_str(msg.data)
                        elif msg.type == aiohttp.WSMsgType.BINARY:
                            await server_ws.send_bytes(msg.data)
                        else:
                            break

                async def browser_to_app() -> None:
                    async for msg in server_ws:
                        if msg.type == aiohttp.WSMsgType.TEXT:
                            await app_ws.send_str(msg.data)
                        elif msg.type == aiohttp.WSMsgType.BINARY:
                            await app_ws.send_bytes(msg.data)
                        else:
                            break

                tasks = [asyncio.ensure_future(app_to_browser()), asyncio.ensure_future(browser_to_app())]
                _done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
                for task in pending:
                    task.cancel()
        except (aiohttp.ClientError, TimeoutError) as err:
            _LOGGER.debug("Claude Chat WebSocket closed: %s", err)
        finally:
            await server_ws.close()
        return server_ws

    async def get(self, request: web.Request, token: str, path: str) -> web.StreamResponse:
        return await self._proxy(request, token, path)

    async def post(self, request: web.Request, token: str, path: str) -> web.StreamResponse:
        return await self._proxy(request, token, path)

    async def put(self, request: web.Request, token: str, path: str) -> web.StreamResponse:
        return await self._proxy(request, token, path)

    async def patch(self, request: web.Request, token: str, path: str) -> web.StreamResponse:
        return await self._proxy(request, token, path)

    async def delete(self, request: web.Request, token: str, path: str) -> web.StreamResponse:
        return await self._proxy(request, token, path)

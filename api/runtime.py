"""Keep local settings and HTTP clients separate from the Workers runtime."""

import asyncio
import os
import sys

import httpx

WORKER = sys.platform == "emscripten"


def setting(name: str) -> str:
    if WORKER:
        from workers import env

        return getattr(env, name, "")
    return os.getenv(name, "")


def openrouter_key() -> str:
    # Old environment variables must never re-enable hosted inference.
    return ""


class FetchTransport(httpx.AsyncBaseTransport):
    """Send the Lab's JSON requests through Workers Fetch, with the original timeout."""

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        from workers import fetch

        headers = {
            k: v
            for k, v in request.headers.items()
            if k in {"content-type", "authorization", "accept"}
        }
        try:
            async with asyncio.timeout(request.extensions["timeout"]["read"]):
                response = await fetch(
                    str(request.url),
                    method=request.method,
                    headers=headers,
                    body=request.content.decode() or None,
                    redirect="manual",
                )
                content = await response.bytes()
        except TimeoutError as exc:
            raise httpx.ReadTimeout("Upstream timed out", request=request) from exc
        except OSError as exc:
            raise httpx.ConnectError("Upstream unavailable", request=request) from exc

        # Fetch already decompresses the response. Only relay headers the Lab uses.
        return httpx.Response(
            response.status,
            headers={
                k: v
                for k, v in response.headers.items()
                if k.lower() in {"content-type", "retry-after"}
            },
            content=content,
        )


def http_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=FetchTransport() if WORKER else None)

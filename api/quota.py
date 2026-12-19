"""One persistent budget for free model calls across sessions and deployments."""

from .runtime import WORKER

CREATE_CALLS = "CREATE TABLE IF NOT EXISTS model_calls (id INTEGER PRIMARY KEY, created REAL)"

# A single conditional insert reserves the call before any upstream I/O.
RESERVE_CALL = """
    INSERT INTO model_calls(created)
    SELECT ? WHERE (SELECT COUNT(*) FROM model_calls WHERE created > ?) < 50
    AND (SELECT COUNT(*) FROM model_calls WHERE created > ?) < 20
"""


async def reserve_call() -> None:
    if not WORKER:
        return

    from workers import env

    try:
        allowed = await env.WORKSHOPS.getByName("lab").reserve_call()
    except Exception as exc:
        # A failed reservation must follow the same local fallback as a rejected call.
        raise ValueError("OpenRouter quota unavailable") from exc
    if allowed is not True:
        raise ValueError("OpenRouter quota exhausted")

"""One persistent budget for paid model calls across sessions and deployments."""

from .runtime import WORKER

CREATE_CALLS = "CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY, created REAL)"

# A single conditional insert reserves the call before any upstream I/O.
RESERVE_CALL = """
    INSERT INTO calls(created)
    SELECT ? WHERE (SELECT COUNT(*) FROM calls) < 500
    AND (SELECT COUNT(*) FROM calls WHERE created > ?) < 30
"""


async def model_limits() -> dict:
    if not WORKER:
        return {}

    from workers import env

    try:
        allowed = await env.WORKSHOPS.getByName("lab").reserve_call()
    except Exception as exc:
        # A failed reservation must follow the same local fallback as a rejected call.
        raise ValueError("Jury quota unavailable") from exc
    if allowed is not True:
        raise ValueError("Jury quota exhausted")
    return {"reasoning": {"effort": "low"}, "max_output_tokens": 512}

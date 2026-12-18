"""Public inputs and exact string amounts for read-only Fuji checks."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from .rpc import ADDRESS, CHAIN_ID, HASH

Address = Annotated[str, Field(pattern=ADDRESS)]
Amount = Annotated[str, Field(max_length=260, pattern=r"^[0-9]+(\.[0-9]+)?$")]


class BalanceQuery(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    address: Address


class TransferQuery(BalanceQuery):
    tx_hash: str = Field(pattern=HASH)
    asset: Literal["AVAX"] | Address = "AVAX"
    amount: Amount | None = None


class Token(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)

    address: Address
    symbol: str = Field(min_length=1, max_length=24)
    decimals: int = Field(ge=0, le=255)


class Holding(BaseModel):
    asset: str
    symbol: str
    decimals: int
    state: Literal["ok", "unsupported", "unavailable"] = "unavailable"
    amount: str | None = None


class Snapshot(BaseModel):
    address: Address
    chain_id: int = CHAIN_ID
    block: int | None = None
    retry_after: int | None = None


class BalanceResult(Snapshot):
    kind: Literal["balance"] = "balance"
    state: Literal["ok", "partial", "network_mismatch", "rpc_error", "limited", "config_error"]
    assets: list[Holding] = Field(default_factory=list)


class Movement(BaseModel):
    asset: str
    sender: Address
    recipient: Address
    amount: str
    # Unknown contracts use raw units and no symbol.
    symbol: str | None = None


class TransferResult(Snapshot):
    kind: Literal["transfer"] = "transfer"
    state: Literal[
        "matched",
        "observed",
        "wrong_recipient",
        "wrong_asset",
        "wrong_amount",
        "unsupported_asset",
        "invalid_amount",
        "reverted",
        "pending",
        "unknown",
        "network_mismatch",
        "rpc_error",
        "limited",
        "config_error",
    ]
    tx_hash: str
    asset: str
    amount: str | None
    sender: str | None = None
    destination: str | None = None
    value: str | None = None
    success: bool | None = None
    movements: list[Movement] = Field(default_factory=list)


class TokenLead(BaseModel):
    address: Address
    symbol: str


class Activity(Movement):
    tx_hash: str
    block: int
    timestamp: int


class TransactionLead(BaseModel):
    tx_hash: str
    block: int
    timestamp: int
    sender: Address
    target: Address | None


class DiscoveryResult(BaseModel):
    kind: Literal["discovery"] = "discovery"
    address: Address
    chain_id: int = CHAIN_ID
    state: Literal["ok", "unavailable", "limited"] = "ok"
    fetched_at: int
    pages: int = 0
    truncated: bool = False
    stale: bool = False
    tokens: list[TokenLead] = Field(default_factory=list)
    activity: list[Activity] = Field(default_factory=list)
    transactions: list[TransactionLead] = Field(default_factory=list)


def units(value: int, decimals: int) -> str:
    """Format uint256 without binary floats or a rounded Decimal context."""
    if not decimals:
        return str(value)
    digits = str(value).zfill(decimals + 1)
    return (digits[:-decimals] + "." + digits[-decimals:]).rstrip("0").rstrip(".")

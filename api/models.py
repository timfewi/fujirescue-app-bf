import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .funds_models import Address, Amount, BalanceResult, TransferResult
from .inference import Model
from .rpc import ADDRESS, HASH

TX_IN_TEXT = re.compile(r"(?<!\w)0x[a-fA-F0-9]{64}(?!\w)")
CODE_IN_TEXT = re.compile(r"\b(?!ERC-)[A-Z]{2,12}-[A-Z0-9]{2,12}\b")
GUESTBOOK = re.compile(r"\bguest ?book\b", re.I)
ADDRESS_IN_TEXT = re.compile(r"(?<!\w)0x[a-fA-F0-9]{40}(?!\w)")


class PostCheck(BaseModel):
    """Public intent saved by the lesson. A missing hash starts a bounded entry search."""

    model_config = ConfigDict(extra="forbid")
    tx_hash: str | None = Field(default=None, pattern=HASH)
    guestbook: str = Field(pattern=ADDRESS)
    signer: str = Field(pattern=ADDRESS)
    code: str = Field(min_length=1, max_length=280)

    @model_validator(mode="after")
    def validate_bytes(self):
        if len(self.code.encode()) > 280:
            raise ValueError("Guestbook messages are limited to 280 bytes")
        return self


class GuideTurn(BaseModel):
    question: str = Field(min_length=1, max_length=400)
    answer: str = Field(min_length=1, max_length=1600)


class ModelChoice(BaseModel):
    # Previous clients explicitly request OpenRouter without a model ID.
    model: Model = Model.GLM
    use_openrouter: bool = Field(default=False, strict=True)
    use_workers_ai: bool = Field(default=False, strict=True)

    @property
    def ai_enabled(self) -> bool:
        return self.use_openrouter or self.use_workers_ai

    @model_validator(mode="after")
    def check_provider(self):
        if (self.use_openrouter and self.model.workers_ai) or (
            self.use_workers_ai and not self.model.workers_ai
        ):
            raise ValueError("Model and provider do not match")
        return self


class Inquiry(ModelChoice):
    # Whitespace is significant in both the ABI and a Signed event.
    model_config = ConfigDict(extra="forbid")

    mode: Literal["live", "demo"] = "live"
    question: str = Field(default="", max_length=400)
    tx_hash: str | None = Field(default=None, pattern=HASH)
    guestbook: str | None = Field(default=None, pattern=ADDRESS)
    signer: str | None = Field(default=None, pattern=ADDRESS)
    code: str | None = Field(default=None, min_length=1, max_length=280)
    history: list[GuideTurn] = Field(default_factory=list, max_length=3)
    explain_only: bool = Field(default=False, strict=True)
    address: str | None = Field(default=None, pattern=ADDRESS)
    asset: Literal["AVAX"] | Address | None = None
    amount: Amount | None = None

    @property
    def entry_lookup(self) -> bool:
        return bool(
            self.mode == "demo" or self.guestbook or self.code or GUESTBOOK.search(self.question)
        )

    @model_validator(mode="after")
    def extract(self):
        if not self.address:
            addresses = {a.lower() for a in ADDRESS_IN_TEXT.findall(self.question)}
            if len(addresses) == 1:
                self.address = addresses.pop()
        hashes = set(TX_IN_TEXT.findall(self.question))
        if self.tx_hash:
            hashes.add(self.tx_hash)
        if len({h.lower() for h in hashes}) > 1:
            raise ValueError("Check one transaction at a time")
        if hashes:
            self.tx_hash = next(iter(hashes)).lower()
        if self.code is None and self.entry_lookup:
            codes = set(CODE_IN_TEXT.findall(self.question))
            if len(codes) == 1:
                self.code = next(iter(codes))
        if self.code and len(self.code.encode()) > 280:
            raise ValueError("Guestbook messages are limited to 280 bytes")
        return self


class Trace(BaseModel):
    action: str
    status: Literal["ok", "warning", "error", "info"] = "ok"
    detail: str = ""


class Evidence(BaseModel):
    tx_hash: str
    block: int
    sender: str
    target: str | None
    timestamp: int
    success: bool
    signed: bool = False
    message: str | None = None


class Scan(BaseModel):
    first: int
    last: int
    completed: int
    total: int
    matches: int


class Probe(BaseModel):
    # Inclusive offsets into the ordered 100-block windows, from oldest to newest.
    target: int
    pivot: int
    left: int
    right: int
    timestamp: int


class SearchPath(BaseModel):
    ranges: list[tuple[int, int]]
    probes: list[Probe] = Field(default_factory=list)
    selected: list[int] = Field(default_factory=list)
    read: list[int] = Field(default_factory=list)
    blocks: list[int] = Field(default_factory=list)
    gap: int | None = None


class LessonIntent(BaseModel):
    lesson: Literal["post", "deploy"]


class Result(BaseModel):
    guidance: str | None = None
    intent: LessonIntent | None = None
    funds: BalanceResult | TransferResult | None = None
    state: str
    receipt: Evidence | None = None
    scan: Scan | None = None
    path: SearchPath | None = None
    candidates: list[str] = Field(default_factory=list)
    trace: list[Trace] = Field(default_factory=list)
    agent: Literal["local", "openrouter", "workers_ai", "fallback"] = "local"
    next_step: str | None = None
    retry_after: int | None = None
    original_state: str | None = None
    original_receipt: Evidence | None = None
    extracted: str | None = None
    expected_message: str | None = None
    expected_contract: str | None = None
    expected_signer: str | None = None
    requested_hash: str | None = None

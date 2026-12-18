import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

HASH = r"^0x[a-fA-F0-9]{64}$"
ADDRESS = r"^0x[a-fA-F0-9]{40}$"
TX_IN_TEXT = re.compile(r"(?<!\w)0x[a-fA-F0-9]{64}(?!\w)")
CODE_IN_TEXT = re.compile(r"\b[A-Z]{2,12}-[A-Z0-9]{2,12}\b")


class Inquiry(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    mode: Literal["live", "demo"] = "live"
    question: str = Field(default="", max_length=400)
    tx_hash: str | None = Field(default=None, pattern=HASH)
    guestbook: str | None = Field(default=None, pattern=ADDRESS)
    signer: str | None = Field(default=None, pattern=ADDRESS)
    code: str | None = Field(default=None, min_length=1, max_length=280)
    use_grok: bool = False

    @model_validator(mode="after")
    def extract(self):
        hashes = set(TX_IN_TEXT.findall(self.question))
        if self.tx_hash:
            hashes.add(self.tx_hash)
        if len({h.lower() for h in hashes}) > 1:
            raise ValueError("Check one transaction at a time")
        if hashes:
            self.tx_hash = next(iter(hashes)).lower()
        if self.code is None:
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


class Result(BaseModel):
    state: str
    receipt: Evidence | None = None
    scan: Scan | None = None
    path: SearchPath | None = None
    candidates: list[str] = Field(default_factory=list)
    trace: list[Trace] = Field(default_factory=list)
    agent: Literal["local", "grok", "fallback"] = "local"
    next_step: str | None = None
    retry_after: int | None = None
    original_state: str | None = None
    extracted: str | None = None

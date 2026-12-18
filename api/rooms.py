"""Workshop access, room capacity and participant progress shared by both stores."""

import secrets
from time import time
from typing import Annotated, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

ROOM_SECONDS = 4 * 3600
Code = Annotated[str, Field(pattern=r"^[0-9a-f]{12}$")]
Setup = Literal[
    "wallet", "network", "unchecked", "checking", "contract", "gas", "unavailable", "ready"
]
Transaction = Literal["idle", "submitted", "pending", "unresolved", "reverted", "confirmed"]


class Progress(BaseModel):
    model_config = ConfigDict(extra="forbid")
    setup: Setup = "unchecked"
    post: Transaction = "idle"
    deploy: Transaction = "idle"


class Invite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: Code


class Access(Invite):
    key: str = Field(pattern=r"^[0-9a-f]{48}$")


class Update(Access):
    progress: Progress
    sequence: int = Field(strict=True, ge=1, le=2**53 - 1)


class Seat(BaseModel):
    number: int
    progress: Progress = Field(default_factory=Progress)
    seen: float = Field(default_factory=time)
    sequence: int = 0


class Room(BaseModel):
    host: str = Field(default_factory=lambda: secrets.token_hex(24))
    expires: float = Field(default_factory=lambda: time() + ROOM_SECONDS)
    seats: dict[str, Seat] = Field(default_factory=dict)
    issued: int = 0

    def apply(self, action: str, data: Invite):
        now = time()
        self.seats = {k: v for k, v in self.seats.items() if now - v.seen < 300}
        if action == "join":
            if len(self.seats) >= 64:
                raise HTTPException(409, "Workshop full.")
            self.issued += 1
            key = secrets.token_hex(24)
            self.seats[key] = Seat(number=self.issued)
            return {"code": data.code, "key": key, "number": self.issued}
        if not isinstance(data, Access):
            raise HTTPException(403, "Participant access required.")
        if action == "update" and isinstance(data, Update):
            seat = self.seats.get(data.key)
            if not seat:
                raise HTTPException(403, "Join the workshop again.")
            if data.sequence > seat.sequence:
                seat.progress, seat.sequence, seat.seen = data.progress, data.sequence, now
            return {"number": seat.number}
        host = secrets.compare_digest(self.host, data.key)
        if action == "leave":
            if host:
                self.expires = 0
            else:
                self.seats.pop(data.key, None)
            return {"left": True}
        if action != "board" or not host:
            raise HTTPException(403, "Instructor access required.")
        return [
            {"number": s.number, "age": int(now - s.seen), **s.progress.model_dump()}
            for s in self.seats.values()
        ]


def new_code(active):
    if len(active) >= 64:
        raise HTTPException(429, "Too many active workshops.")
    code = secrets.token_hex(6)
    while code in active:
        code = secrets.token_hex(6)
    return code

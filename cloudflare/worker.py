"""Cloudflare entry point. Static files are served directly from web/dist."""

from time import time
from urllib.parse import urlsplit

from fastapi import HTTPException
from workers import DurableObject, Response, WorkerEntrypoint, asgi

from api.main import app
from api.workshop import Access, Invite, Room, Update, new_code


class Default(WorkerEntrypoint):
    async def fetch(self, request):
        path = urlsplit(request.url).path
        if not path.startswith("/api/"):
            return Response("Not found", status=404)
        if request.method == "POST":
            size = request.headers.get("content-length")
            if not size or not size.isdecimal() or int(size) > 16384:
                return Response("Expected a JSON body up to 16 KiB", status=413)
            limit = self.env.ROOM_LIMIT if path == "/api/workshop/create" else self.env.API_LIMIT
            ip = request.headers.get("cf-connecting-ip") or "local"
            if not (await limit.limit({"key": ip}))["success"]:
                return Response("Too many requests", status=429, headers={"Retry-After": "60"})
        return await asgi.fetch(app, request, self.env, self.ctx)


class Workshops(DurableObject):
    """Serialize room changes across locations, preserving the Lab's 64-room limit."""

    def __init__(self, ctx, env):
        super().__init__(ctx, env)
        self.sql = self.ctx.storage.sql
        self.sql.exec(
            "CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, expires REAL, body TEXT)"
        )

        self.sql.exec("CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY, created REAL)")

    async def reserve_call(self):
        # Count every upstream attempt, including failures, before calling xAI.
        # This quota is shared by all sessions and survives redeployments.
        self.sql.exec(
            "INSERT INTO calls(created) SELECT ? WHERE "
            "(SELECT COUNT(*) FROM calls) < 500 AND "
            "(SELECT COUNT(*) FROM calls WHERE created > ?) < 30",
            time(),
            time() - 60,
        )
        return self.sql.exec("SELECT changes() AS n").one()["n"] == 1

    async def schedule_cleanup(self):
        rows = self.sql.exec("SELECT expires FROM rooms ORDER BY expires LIMIT 1").toArray()
        if rows:
            await self.ctx.storage.setAlarm(int(rows[0]["expires"] * 1000) + 1)

    async def alarm(self):
        self.sql.exec("DELETE FROM rooms WHERE expires <= ?", time())
        await self.schedule_cleanup()

    async def operate(self, action, payload):
        # No awaits between reading a room and writing the result.
        try:
            if action == "create":
                self.sql.exec("DELETE FROM rooms WHERE expires <= ?", time())
                codes = {row["code"] for row in self.sql.exec("SELECT code FROM rooms").toArray()}
                code = new_code(codes)
                room = Room()
                self.sql.exec(
                    "INSERT INTO rooms VALUES (?, ?, ?)", code, room.expires, room.model_dump_json()
                )
                await self.schedule_cleanup()
                return {"result": {"code": code, "key": room.host}}

            model = {"join": Invite, "board": Access, "leave": Access, "update": Update}[action]
            data = model.model_validate(payload)
            rows = self.sql.exec(
                "SELECT body FROM rooms WHERE code = ? AND expires > ?", data.code, time()
            ).toArray()
            if not rows:
                raise HTTPException(404, "Workshop not found or expired.")
            room = Room.model_validate_json(rows[0]["body"])
            result = room.apply(action, data)
            if not room.expires:
                self.sql.exec("DELETE FROM rooms WHERE code = ?", data.code)
            elif action != "board":
                self.sql.exec(
                    "UPDATE rooms SET body = ? WHERE code = ?", room.model_dump_json(), data.code
                )
            return {"result": result}
        except HTTPException as error:
            return {"error": error.detail, "status": error.status_code}

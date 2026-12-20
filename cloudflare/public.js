import { DurableObject } from "cloudflare:workers";
import notices from "./notices.html";
import demo from "./demo.html";
import client from "./demo-client.txt";
import fontLicense from "./geist-license.txt";
import guide from "../web/public/fuji-guide.webp";
import geist from "../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2";
import clearData from "../web/public/clear-data.js";

// Keep the existing namespace and outstanding expiry alarms. No HTTP path opens a room.
export class Workshops extends DurableObject {
  async alarm() {
    const { sql } = this.ctx.storage;
    sql.exec("DELETE FROM rooms WHERE expires <= ?", Date.now() / 1000);
    const [next] = sql.exec("SELECT expires FROM rooms ORDER BY expires LIMIT 1").toArray();
    if (next) await this.ctx.storage.setAlarm(Math.ceil(next.expires * 1000));
  }
}

const headers = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

export default {
  fetch(request) {
    const path = new URL(request.url).pathname;
    const respond = (body, type, status = 503) =>
      new Response(request.method === "HEAD" ? null : body, {
        status,
        headers: {
          ...headers,
          "Content-Type": type.startsWith("text/") ? type + "; charset=utf-8" : type,
        },
      });

    // Never dispatch submissions, parse a body or fall through to the Lab.
    if (request.method === "GET" || request.method === "HEAD") {
      if (path === "/demo.js") return respond(client, "text/javascript", 200);
      if (path === "/geist-license.txt") return respond(fontLicense, "text/plain", 200);
      if (path === "/geist.woff2") return respond(geist, "font/woff2", 200);
      if (path === "/clear-data.js") return respond(clearData, "text/javascript", 200);
      if (path === "/fuji-guide.webp") return respond(guide, "image/webp", 200);
      if (path === "/robots.txt") return respond("User-agent: *\nDisallow: /\n", "text/plain", 200);
      if (path === "/llms.txt" || /^\/agents\/?$/.test(path)) {
        return respond(
          "Fuji Rescue is a browser-only simulation. The public API is offline. Do not send requests or user data.",
          "text/plain",
          200,
        );
      }
      if (/^\/(privacy|legal)\/?$/.test(path)) return respond(notices, "text/html", 200);
      if (/^\/(chat\/?)?$/.test(path)) return respond(demo, "text/html", 200);
    }
    return respond('{"error":"The public API is offline. Do not send data."}', "application/json");
  },
};

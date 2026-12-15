import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import recommendation from "./api/recommend.mjs";

const port = Number(process.env.PORT ?? 3000);
const address = `http://localhost:${port}`;
const files = new Map([
  ["/index.html", "text/html; charset=utf-8"],
  ["/styles.css", "text/css; charset=utf-8"],
  ["/script.js", "text/javascript; charset=utf-8"],
  ["/lib/roles.mjs", "text/javascript; charset=utf-8"],
  ["/조정석.webp", "image/webp"],
  ["/assets/reaction-thumbs-up.jpg", "image/jpeg"],
  ["/assets/reaction-smile.jpg", "image/jpeg"],
  ["/assets/reaction-surprise.jpg", "image/jpeg"],
  ["/assets/reaction-idea.jpg", "image/jpeg"]
]);

createServer(async (incoming, outgoing) => {
  try {
    const pathname = decodeURIComponent(new URL(incoming.url, address).pathname);
    if (pathname === "/api/recommend") {
      const request = new Request(new URL("/api/recommend", address), {
        method: incoming.method,
        headers: incoming.headers,
        ...(incoming.method === "POST" && { body: Readable.toWeb(incoming), duplex: "half" })
      });
      const result = await recommendation.fetch(request);
      outgoing.writeHead(result.status, Object.fromEntries(result.headers));
      outgoing.end(Buffer.from(await result.arrayBuffer()));
      return;
    }

    const path = pathname === "/" ? "/index.html" : pathname;
    const contentType = files.get(path);
    if (!contentType || !["GET", "HEAD"].includes(incoming.method)) {
      outgoing.writeHead(404).end();
      return;
    }

    const file = await readFile(new URL("." + path, import.meta.url));
    outgoing.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-store" });
    outgoing.end(incoming.method === "HEAD" ? undefined : file);
  } catch {
    outgoing.writeHead(500, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    outgoing.end(JSON.stringify({ error: "unavailable" }));
  }
}).listen(port, "localhost", () => console.log(`로컬 체험 주소: ${address}`));

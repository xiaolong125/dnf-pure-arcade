// Pure static local dev server for DNF Pure Arcade
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../public/", import.meta.url));
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
};
const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || "127.0.0.1";

async function answer(req) {
  const { pathname } = new URL(req.url, "http://localhost");
  const file = path.join(ROOT, decodeURIComponent(pathname === "/" ? "/index.html" : pathname));
  if (!file.startsWith(ROOT)) return new Response("Not found", { status: 404 });
  try {
    return new Response(await fs.readFile(file), {
      headers: {
        "content-type": TYPES[path.extname(file)] || "application/octet-stream",
        "cache-control": "no-cache",
      },
    });
  } catch (err) {
    if (err.code === "ENOENT" || err.code === "EISDIR") return new Response("Not found", { status: 404 });
    throw err;
  }
}

http.createServer(async (req, res) => {
  let r;
  try { r = await answer(req); } catch (err) { console.error(err); r = new Response("Server error", { status: 500 }); }
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).on("error", (err) => {
  console.error(err.code === "EADDRINUSE" ? `端口 ${port} 已被占用，可换端口：PORT=8090 npm run dev` : err);
  process.exit(1);
}).listen(port, host, () => {
  console.log(`游戏地址：http://localhost:${port}`);
  if (host === "0.0.0.0") {
    const lan = Object.values(os.networkInterfaces()).flat().filter((a) => a.family === "IPv4" && !a.internal);
    for (const a of lan) console.log(`局域网地址：http://${a.address}:${port}`);
  }
});

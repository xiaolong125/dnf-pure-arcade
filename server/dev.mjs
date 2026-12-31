// Pure static local dev server for DNF Pure Arcade (supports local BGM audio pack auto-discovery)
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../public/", import.meta.url));
const BGM_DIR = path.join(ROOT, "assets", "bgm");
const AUDIO_EXTS = [".mp3", ".ogg", ".m4a", ".wav", ".flac"];
const TRACK_IDS = ["title", "camp", "dungeon", "frost_dungeon", "boss", "frost_boss", "victory"];
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".flac": "audio/flac",
};
const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || "127.0.0.1";

async function scanLocalBgm() {
  const found = {};
  try {
    const files = await fs.readdir(BGM_DIR);
    const lowerMap = new Map(files.map((f) => [f.toLowerCase(), f]));
    for (const id of TRACK_IDS) {
      for (const ext of AUDIO_EXTS) {
        const hit = lowerMap.get(`${id}${ext}`);
        if (hit) { found[id] = `assets/bgm/${hit}`; break; }
      }
    }
  } catch {}
  return found;
}

async function answer(req) {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/api/bgm-list") {
    const body = JSON.stringify(await scanLocalBgm());
    return new Response(body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-cache" } });
  }
  const file = path.join(ROOT, decodeURIComponent(pathname === "/" ? "/index.html" : pathname));
  if (!file.startsWith(ROOT)) return new Response("Not found", { status: 404 });
  try {
    return new Response(await fs.readFile(file), {
      headers: {
        "content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
        "cache-control": "no-store",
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
}).listen(port, host, async () => {
  const found = Object.keys(await scanLocalBgm());
  console.log(`游戏地址：http://localhost:${port}`);
  if (found.length) console.log(`已加载本地音乐包：${found.join(", ")}`);
  else console.log(`提示：可将你的 DNF MP3 放入 public/assets/bgm/ 或在城镇菜单「音乐包」中直接选取`);
  if (host === "0.0.0.0") {
    const lan = Object.values(os.networkInterfaces()).flat().filter((a) => a.family === "IPv4" && !a.internal);
    for (const a of lan) console.log(`局域网地址：http://${a.address}:${port}`);
  }
});

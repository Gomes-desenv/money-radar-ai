// Servidor de produção do Money Radar AI: serve dist/ e os endpoints /api.
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { loadLocalEnv } from "./server/env.mjs";
import { createApiHandler } from "./server/handler.mjs";

loadLocalEnv();
const PORT = Number(process.env.PORT || 4173);
// Por padrão escuta só localmente. Em container/hospedagem, defina HOST=0.0.0.0.
const HOST = process.env.HOST || "127.0.0.1";
const DIST = resolve(process.cwd(), "dist");
const handleApi = createApiHandler({ env: process.env });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

function serveStatic(req, res, pathname) {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(key, value);
  if (!existsSync(DIST)) {
    res.statusCode = 503;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Build ausente. Rode npm run build antes de npm start.");
    return;
  }
  let decoded = "/";
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.statusCode = 400;
    res.end("Bad request");
    return;
  }
  if (decoded.includes("\0")) {
    res.statusCode = 400;
    res.end("Bad request");
    return;
  }
  let filePath = resolve(DIST, "." + decoded);
  if (!filePath.startsWith(DIST + sep) && filePath !== DIST) {
    res.statusCode = 403;
    res.end("Forbidden");
    return;
  }
  if (existsSync(filePath) && statSync(filePath).isDirectory()) filePath = resolve(filePath, "index.html");
  if (!existsSync(filePath)) {
    if (extname(decoded)) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }
    filePath = resolve(DIST, "index.html");
  }
  const ext = extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
  if (ext === ".html") res.setHeader("Cache-Control", "no-cache");
  else if (filePath.includes(`${sep}assets${sep}`)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  else res.setHeader("Cache-Control", "public, max-age=3600");
  if ((req.method || "GET").toUpperCase() === "HEAD") {
    res.end();
    return;
  }
  const stream = createReadStream(filePath);
  stream.on("error", () => {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Erro ao ler o arquivo.");
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

const server = createServer(async (req, res) => {
  let pathname = "/";
  try {
    pathname = new URL(req.url || "/", "http://127.0.0.1").pathname;
  } catch {
    res.statusCode = 400;
    res.end("Bad request");
    return;
  }
  if (pathname.startsWith("/api/")) {
    try {
      await handleApi(req, res);
    } catch {
      if (!res.writableEnded) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ ok: false, error: "internal_error", message: "Algo deu errado no servidor." }));
      }
    }
    return;
  }
  if ((req.method || "GET").toUpperCase() !== "GET" && (req.method || "").toUpperCase() !== "HEAD") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD");
    res.end("Method not allowed");
    return;
  }
  serveStatic(req, res, pathname);
});

server.requestTimeout = 120_000;
server.headersTimeout = 20_000;
server.keepAliveTimeout = 65_000;

server.listen(PORT, HOST, () => {
  console.log(`Money Radar AI em http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
});

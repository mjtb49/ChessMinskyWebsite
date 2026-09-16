import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const ROOT = await realpath(fileURLToPath(new URL("../dist/", import.meta.url)));
const HOST = "127.0.0.1";
const PORT = 4173;
const CONTENT_TYPES = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".ndjson", "application/x-ndjson; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".ico", "image/x-icon"],
]);

function isInsideRoot(filename) {
  const relative = path.relative(ROOT, filename);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function reply(response, status, message) {
  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(`${message}\n`);
}

const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    reply(response, 405, "Method not allowed");
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(request.url.split("?")[0]);
  } catch {
    reply(response, 400, "Bad request");
    return;
  }
  // Reject Windows separators, drive paths, alternate data streams, and NULs.
  if (!pathname.startsWith("/") || /[\\:\0]/.test(pathname)) {
    reply(response, 400, "Bad request");
    return;
  }

  try {
    let filename = path.resolve(ROOT, `.${pathname}`);
    if (!isInsideRoot(filename)) {
      reply(response, 403, "Forbidden");
      return;
    }
    filename = await realpath(filename);
    if (!isInsideRoot(filename)) {
      reply(response, 403, "Forbidden");
      return;
    }
    if ((await stat(filename)).isDirectory()) {
      filename = await realpath(path.join(filename, "index.html"));
      if (!isInsideRoot(filename)) {
        reply(response, 403, "Forbidden");
        return;
      }
    }
    const info = await stat(filename);
    if (!info.isFile()) {
      reply(response, 404, "Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": CONTENT_TYPES.get(path.extname(filename).toLowerCase()) ?? "application/octet-stream",
      "Content-Length": info.size,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (request.method === "HEAD") response.end();
    else await pipeline(createReadStream(filename), response);
  } catch (error) {
    if (response.headersSent || response.destroyed) {
      response.destroy();
      return;
    }
    const status = ["ENOENT", "ENOTDIR"].includes(error.code) ? 404
      : ["EACCES", "EPERM"].includes(error.code) ? 403 : 500;
    reply(response, status, status === 404 ? "Not found" : status === 403 ? "Forbidden" : "Internal server error");
  }
});

server.on("error", (error) => {
  console.error(error.code === "EADDRINUSE"
    ? `Port ${PORT} is already in use. Stop the other server and try again.`
    : `Preview server failed: ${error.message}`);
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log(`Viewer: http://${HOST}:${PORT}/`);
  console.log("Press Ctrl+C to stop.");
});

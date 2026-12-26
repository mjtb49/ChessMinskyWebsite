import { createReadStream } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";
import {reviewAssets} from "./review-assets.js";
import {paperFiles} from "./paper-files.js";

const ROOT = await realpath(fileURLToPath(new URL("../../src/", import.meta.url)));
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
  [".pdf", "application/pdf"],
  [".tex", "text/plain; charset=utf-8"],
  [".zip", "application/zip"],
]);

function isInsideRoot(root, filename) {
  const relative = path.relative(root, filename);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function reply(response, status, message) {
  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(`${message}\n`);
}

function acceptsGzip(header = "") {
  const encodings = new Map(header.toLowerCase().split(",").map(entry => {
    const [name, quality] = entry.trim().split(/\s*;\s*q=/);
    return [name, quality === undefined ? 1 : Number(quality)];
  }));
  return (encodings.get("gzip") ?? encodings.get("*") ?? 0) > 0;
}

function matchesValidator(header, tag) {
  return header?.split(",").some(value => {
    const candidate = value.trim();
    return candidate === "*" || candidate.replace(/^W\//, "") === tag;
  });
}

let localReviews;
function localReviewFiles(filename, version) {
  if (localReviews?.version !== version) {
    const files = readFile(filename).then(reviewAssets).catch(error => {
      if (localReviews?.files === files) localReviews = undefined;
      throw error;
    });
    localReviews = {version, files};
  }
  return localReviews.files;
}

async function serve(request, response, root, basePath) {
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
  if (!pathname.startsWith(basePath)) {
    reply(response, 404, "Not found");
    return;
  }
  pathname = "/" + pathname.slice(basePath.length);

  try {
    // The development server derives the same files that the Pages build
    // writes to disk. Edits to the canonical approvals retire the old index.
    const reviewFile = root === ROOT && /^\/data\/reviews\/by-geometry\/(index\.json|[0-9a-f]{64}\.json)$/.exec(pathname)?.[1];
    const paper = root === ROOT && pathname.startsWith("/paper/") && paperFiles.get(pathname.slice("/paper/".length));
    const requested = paper || path.resolve(root, `.${reviewFile ? "/data/reviews/component-redesign-reviews.json" : pathname}`);
    if (!paper && !isInsideRoot(root, requested)) {
      reply(response, 403, "Forbidden");
      return;
    }
    let filename = await realpath(requested);
    if (paper ? filename !== paper : !isInsideRoot(root, filename)) {
      reply(response, 403, "Forbidden");
      return;
    }
    let info = await stat(filename, {bigint: true});
    if (info.isDirectory()) {
      filename = await realpath(path.join(filename, "index.html"));
      if (!isInsideRoot(root, filename)) {
        reply(response, 403, "Forbidden");
        return;
      }
      info = await stat(filename, {bigint: true});
    }
    if (!info.isFile()) {
      reply(response, 404, "Not found");
      return;
    }
    const type = CONTENT_TYPES.get(path.extname(filename).toLowerCase()) ?? "application/octet-stream";
    const compressible = /^(text\/|application\/(?:json|x-ndjson)|image\/svg)/.test(type);
    const gzip = compressible && acceptsGzip(request.headers["accept-encoding"]);
    // These filenames stay stable across edits. Let the browser retain the
    // bytes but check the current file and representation before every reuse.
    const version = `${info.ino}-${info.size}-${info.mtimeNs}-${info.ctimeNs}`;
    const body = reviewFile ? (await localReviewFiles(filename, version)).get(reviewFile) : null;
    if (reviewFile && !body) { reply(response, 404, "Not found"); return; }
    const tag = `"${version}-${reviewFile || ""}-${gzip ? "gzip" : "identity"}"`;
    const validators = {
      "ETag": `W/${tag}`,
      "Cache-Control": "no-cache",
      ...(compressible ? { "Vary": "Accept-Encoding" } : {}),
    };
    if (matchesValidator(request.headers["if-none-match"], tag)) {
      response.writeHead(304, validators);
      response.end();
      return;
    }
    response.writeHead(200, {
      ...validators,
      "Content-Type": type,
      ...(gzip ? { "Content-Encoding": "gzip" } : { "Content-Length": (body?.length ?? info.size).toString() }),
      "X-Content-Type-Options": "nosniff",
    });
    if (request.method === "HEAD") { response.end(); return; }
    const stream = body ? Readable.from([body]) : createReadStream(filename);
    if (gzip) await pipeline(stream, createGzip(), response);
    else await pipeline(stream, response);
  } catch (error) {
    if (response.headersSent || response.destroyed) {
      response.destroy();
      return;
    }
    const status = ["ENOENT", "ENOTDIR"].includes(error.code) ? 404
      : ["EACCES", "EPERM"].includes(error.code) ? 403 : 500;
    reply(response, status, status === 404 ? "Not found" : status === 403 ? "Forbidden" : "Internal server error");
  }
}

export function createPreviewServer(root = ROOT, basePath = "/") {
  return createServer((request, response) => serve(request, response, root, basePath));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv.includes("--built") ? fileURLToPath(new URL("../../build/", import.meta.url)) : ROOT;
  const basePath = process.argv.includes("--project-path") ? "/ChessMinskyWebsite/" : "/";
  const server = createPreviewServer(root, basePath);
  server.on("error", (error) => {
    console.error(error.code === "EADDRINUSE"
      ? `Port ${PORT} is already in use. Stop the other server and try again.`
      : `Preview server failed: ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(PORT, HOST, () => {
    console.log(`Viewer: http://${HOST}:${PORT}${basePath}`);
    console.log("Press Ctrl+C to stop.");
  });
}

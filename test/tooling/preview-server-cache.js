import assert from "node:assert/strict";
import {once} from "node:events";
import {createHash} from "node:crypto";
import {mkdtemp, realpath, rmdir, unlink, utimes, writeFile} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {createPreviewServer} from "../../tools/web/serve.js";

test("the source server can load each complete approval independently at its published address", async () => {
  const server = createPreviewServer(undefined, "/project/");
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = `http://127.0.0.1:${server.address().port}/project/data/reviews/`;
    const {format,reviews} = await (await fetch(base+"component-redesign-reviews.json")).json();
    const index = await (await fetch(base+"by-geometry/index.json")).json();
    assert.equal(Object.keys(index).length,reviews.length);
    for (const review of reviews) {
      const file = index[review.fingerprint];
      const body = await (await fetch(base+"by-geometry/"+file)).text();
      assert.equal(file,createHash("sha256").update(body).digest("hex")+".json");
      assert.deepEqual(JSON.parse(body),{format,reviews:[review]});
    }
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
  }
});

test("the preview server revalidates warm responses and serves edits and encoding changes", async () => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), "minsky-preview-")));
  const file = path.join(root, "index.html");
  const server = createPreviewServer(root);
  try {
    await writeFile(file, "first");
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = `http://127.0.0.1:${server.address().port}/`;
    const first = await fetch(url, {headers: {"Accept-Encoding": "gzip"}});
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("Content-Encoding"), "gzip");
    assert.equal(first.headers.get("Vary"), "Accept-Encoding");
    assert.equal(first.headers.get("Cache-Control"), "no-cache");
    assert.equal(await first.text(), "first");
    const tag = first.headers.get("ETag");
    assert.match(tag, /^W\//);
    const headers = {"Accept-Encoding": "gzip", "If-None-Match": `"other", ${tag.slice(2)}`};
    for (const method of ["GET", "HEAD"]) {
      const warm = await fetch(url, {method, headers});
      assert.equal(warm.status, 304);
      assert.equal(warm.headers.get("ETag"), tag);
      assert.equal(warm.headers.get("Vary"), "Accept-Encoding");
      assert.equal(await warm.text(), "");
    }
    const identity = await fetch(url, {headers: {...headers, "Accept-Encoding": "identity"}});
    assert.equal(identity.status, 200);
    assert.notEqual(identity.headers.get("ETag"), tag);
    assert.equal(await identity.text(), "first");
    await writeFile(file, "other");
    const nextTime = new Date(Date.now() + 2000);
    await utimes(file, nextTime, nextTime);
    const changed = await fetch(url, {headers});
    assert.equal(changed.status, 200);
    assert.notEqual(changed.headers.get("ETag"), tag);
    assert.equal(await changed.text(), "other");
    await unlink(file);
    assert.equal((await fetch(url, {headers})).status, 404);
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await unlink(file).catch(error => { if (error.code !== "ENOENT") throw error; });
    await rmdir(root);
  }
});

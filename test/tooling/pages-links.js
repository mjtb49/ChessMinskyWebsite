import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createPreviewServer } from "../../tools/web/serve.js";
import { paperFiles, paperVersions } from "../../tools/web/paper-files.js";

test("every public page and its local links load beneath a GitHub Pages project path", async t => {
  const root = process.env.CHECK_PAGES_BUILD ? fileURLToPath(new URL("../../build/", import.meta.url)) : undefined;
  const prefix = "/example-project/";
  const server = createPreviewServer(root, prefix);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = new URL(prefix, `http://127.0.0.1:${server.address().port}`);
  const pages = [
    "", "white-deviation-review.html", "black-deviation-review.html",
    "black-deviation-sandbox.html", "white-guardian-review.html", "victory-march-review.html",
  ];
  const targets = new Set();
  for (const page of pages) {
    const document = new URL(page, base);
    const response = await fetch(document);
    assert.equal(response.status, 200, document.href);
    const html = await response.text();
    if (page === "") {
      const current = paperVersions[0];
      assert.ok(html.includes('href="https://github.com/mjtb49/ChessMinskyWebsite/tree/main/papers/' + current + '"'));
      for (const extension of [".pdf", ".zip"]) {
        assert.ok(html.includes('href="./papers/' + current + extension + '"'), "Missing paper link: " + extension);
      }
    }
    for (const match of html.matchAll(/\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const url = new URL(match[1] ?? match[2], document);
      if (url.origin !== base.origin) continue;
      assert.ok(url.pathname.startsWith(prefix), `${document.pathname} links outside its project: ${url.pathname}`);
      url.hash = "";
      targets.add(url.href);
    }
  }
  for (const target of targets) {
    const response = await fetch(target, { method: "HEAD" });
    assert.equal(response.status, 200, target);
  }
  for (const [file, source] of paperFiles) {
    const response = await fetch(new URL(file, base));
    assert.equal(response.status, 200, file);
    const original = await readFile(source);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(original), "Changed manuscript file: " + file);
  }
  for (const other of ["paper/README.md", "paper/package.json", "papers/README.md", "papers/main.log"]) {
    const response = await fetch(new URL(other, base), { method: "HEAD" });
    assert.equal(response.status, 404, "Unexpected repository file: " + other);
  }
});

import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createPreviewServer } from "../../tools/web/serve.js";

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
  for (const file of ["infinite-chess.pdf", "main.tex", "infinite-chess-source.zip"]) {
    const url = new URL("paper/" + file, base);
    assert.ok(targets.has(url.href), "Missing manuscript link: " + file);
    const response = await fetch(url);
    const original = await readFile(new URL("../../" + file, import.meta.url));
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(original), "Changed manuscript file: " + file);
  }
  for (const other of ["README.md", "package.json"]) {
    const response = await fetch(new URL("paper/" + other, base), { method: "HEAD" });
    assert.equal(response.status, 404, "Unexpected repository file under paper/: " + other);
  }
});

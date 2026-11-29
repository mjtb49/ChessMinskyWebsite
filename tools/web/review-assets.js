import assert from "node:assert/strict";
import {createHash} from "node:crypto";

// Keep a complete, independently validated author review at each URL.
// Changing an approval changes its address, even for the same board geometry.
export function reviewAssets(raw) {
  const {format, reviews} = JSON.parse(raw);
  const index = Object.create(null), files = new Map();
  for (const review of reviews) {
    assert.match(review.fingerprint, /^[a-f0-9]{64}$/);
    assert.ok(!Object.hasOwn(index, review.fingerprint), "Duplicate review geometry");
    const body = Buffer.from(JSON.stringify({format, reviews: [review]}));
    const name = createHash("sha256").update(body).digest("hex") + ".json";
    files.set(name, body);
    index[review.fingerprint] = name;
  }
  files.set("index.json", Buffer.from(JSON.stringify(index)));
  return files;
}

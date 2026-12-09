// The digest identifies the ordered physical placements independently of
// their wire encoding. The assembly index uses the same digest recursively
// on the ordered chunk hashes.
export async function placementDigest(records) {
  return digestText(JSON.stringify(records));
}

export async function digestText(text) {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

// A long ray can evict many local placement arrays. Retain the small,
// verified wire bodies independently so a second ray can reconstruct them
// without downloading or hashing the same field again. This cache is bounded
// even on a custom publication with arbitrarily many distinct chunks.
const verifiedBodies = new WeakMap();
const maxBodyChars = 1024 * 1024;
function rememberBody(store,hash,body,packed) {
  if (body.length > maxBodyChars) return;
  let cache = verifiedBodies.get(store);
  if (!cache) { cache = {entries:new Map(), size:0}; verifiedBodies.set(store,cache); }
  if (cache.entries.has(hash)) return;
  while (cache.size + body.length > maxBodyChars) {
    const oldest = cache.entries.keys().next().value;
    cache.size -= cache.entries.get(oldest).body.length;
    cache.entries.delete(oldest);
  }
  cache.entries.set(hash,{body,packed});
  cache.size += body.length;
}

export function cachedPlacementBody(store,hash) {
  const cache = verifiedBodies.get(store)?.entries;
  const prior = cache?.get(hash);
  if (prior) {
    cache.delete(hash);
    cache.set(hash,prior);
  }
  return prior;
}

export async function verifyPlacementBody(store,key,hash,records,packed) {
  const canonical = JSON.stringify(records);
  if (await digestText(canonical) !== hash)
    throw new Error(`The placement data for ${key} has changed. Reload the position.`);
  rememberBody(store,hash,packed ? JSON.stringify(packed) : canonical,Boolean(packed));
  return records;
}

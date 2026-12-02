// The classifier reads these four fields of the original component.
export function exposureGeometry({source, width, height, pieces}) {
  return JSON.stringify([source, width, height, pieces]);
}

export async function exposureDigest(bytes) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export const classifications = ["defended", "vulnerable", "unsafe"];

export function readExposureRows(template, rows) {
  // The domain includes one square of margin around the original board.
  const stride = template.width + 2;
  const point = index => [index % stride - 1, Math.floor(index / stride) - 1];
  const defenses = new Map();
  for (const [square, category, requiredDefenders, ...offsets] of rows) {
    defenses.set(point(square).join(","), {
      classification: classifications[category],
      requiredDefenders,
      defenders: offsets.map(offset => ({from: point(square + offset)})),
    });
  }
  return {bounds: {minX: -1, minY: -1, maxX: template.width, maxY: template.height}, defenses};
}

export async function readPublishedExposure(template, assets) {
  if (!assets || !globalThis.crypto?.subtle) return null;
  const geometry = new TextEncoder().encode(exposureGeometry(template));
  const digest = assets[await exposureDigest(geometry)];
  if (!digest) return null;
  const response = await fetch(new URL("../../data/exposure/" + digest + ".json", import.meta.url));
  if (!response.ok) return null;
  const bytes = await response.arrayBuffer();
  if (await exposureDigest(bytes) !== digest) return null;
  return readExposureRows(template, JSON.parse(new TextDecoder().decode(bytes)));
}

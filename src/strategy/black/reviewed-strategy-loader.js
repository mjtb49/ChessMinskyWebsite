let resources;

async function readText(url) {
  const response = await fetch(url, {cache: "no-cache"});
  if (!response.ok) throw new Error("Could not load approved responses.");
  return response.text();
}

async function loadIndex() {
  const base = new URL("./data/reviews/by-geometry/index.json", document.baseURI);
  const index = JSON.parse(await readText(base));
  if (!index || Array.isArray(index) || typeof index !== "object"
      || Object.entries(index).some(([key,file]) => !/^[a-f0-9]{64}$/.test(key) || !/^[a-f0-9]{64}\.json$/.test(file)))
    throw new Error("Invalid approval index.");
  return {base,index};
}

async function loadApprovals() {
  // The index is independent of the JS that verifies each arrangement.
  const [{parseReviewBundle}, catalogue] = await Promise.all([
    import("../../review/components/capture-review.js"),
    loadIndex().catch(() => null),
  ]);
  let complete;
  const fullBundle = () => complete ??= readText("./data/reviews/component-redesign-reviews.json")
    .then(raw => new Map(parseReviewBundle(raw).map(review => [review.fingerprint, review])))
    .catch(error => { complete = undefined; throw error; });
  if (!catalogue) return fullBundle();
  const {base,index}=catalogue;
  const pending = new Map();
  return {
    get(fingerprint) {
      if (!Object.hasOwn(index, fingerprint)) return undefined;
      if (!pending.has(fingerprint)) {
        const request = readText(new URL(index[fingerprint], base)).then(raw => {
          const reviews = parseReviewBundle(raw);
          if (reviews.length !== 1 || reviews[0].fingerprint !== fingerprint)
            throw new Error("Incorrect approval geometry.");
          return reviews[0];
        }).catch(() => fullBundle().then(reviews => reviews.get(fingerprint)))
          .catch(error => { pending.delete(fingerprint); throw error; });
        pending.set(fingerprint, request);
      }
      return pending.get(fingerprint);
    },
  };
}

// The overlay and Black's responder share the validated, read-only approvals.
export function loadReviewedStrategy() {
  resources ??= Promise.all([
    import("./machine-strategy.js"),
    loadApprovals(),
  ]).then(([{MachineStrategy, ReviewedBlackOpponent}, approvals]) => ({
    MachineStrategy, ReviewedBlackOpponent, approvals,
  })).catch(error => {
    resources = undefined;
    throw error;
  });
  return resources;
}

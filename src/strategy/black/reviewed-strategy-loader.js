let resources;

// The optional green overlay and Black's responder share the same approval
// download. A failed request may be retried when either feature next needs it.
export function loadReviewedStrategy() {
  resources ??= Promise.all([
    import("./machine-strategy.js"),
    fetch("./data/reviews/component-redesign-reviews.json", {cache: "no-cache"}).then(response => {
      if (!response.ok) throw new Error("Could not load approved responses.");
      return response.text();
    }),
  ]).then(([{MachineStrategy, ReviewedBlackOpponent}, approvals]) => ({
    MachineStrategy, ReviewedBlackOpponent, approvals,
  })).catch(error => {
    resources = undefined;
    throw error;
  });
  return resources;
}

import { fileURLToPath } from "node:url";

// Keep earlier editions available at their permanent URLs. Newest first.
export const paperVersions = ["v2_28dec2026_arxiv_version1", "v1_26dec2026"];
const current = paperVersions[0];
const source = name => fileURLToPath(new URL("../../papers/" + name, import.meta.url));

// Preserve the original links for readers who bookmarked the paper.
export const paperFiles = new Map([
  ["paper/infinite-chess.pdf", source(current + ".pdf")],
  ["paper/infinite-chess-source.zip", source(current + ".zip")],
  ["paper/main.tex", source(current + "/main.tex")],
]);
for (const edition of paperVersions) {
  for (const extension of [".pdf", ".zip"]) {
    paperFiles.set("papers/" + edition + extension, source(edition + extension));
  }
}

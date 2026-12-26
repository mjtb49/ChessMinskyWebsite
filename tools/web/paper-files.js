import { fileURLToPath } from "node:url";

// Only these repository-root files are published under the site's /paper/ URLs.
export const paperFiles = new Map(
  ["infinite-chess.pdf", "main.tex", "infinite-chess-source.zip"].map(name =>
    [name, fileURLToPath(new URL("../../" + name, import.meta.url))]),
);

import {PIECE_CODES} from "../../src/chess/template-rows.js";

export function packViewerTemplate({pieces, ...template}) {
  const rows = [];
  let row, previousX;
  for (const [x, y, piece] of pieces) {
    const code = PIECE_CODES[piece];
    if (!code) throw new Error(`Unknown piece ${piece} in ${template.source}`);
    if (!row || y !== row[1] || x <= previousX) {
      row = [x, y, []];
      rows.push(row);
    } else if (x > previousX + 1) {
      const gap = x - previousX - 1;
      row[2].push(gap === 1 ? "." : `${gap}.`);
    }
    row[2].push(code);
    previousX = x;
  }
  // Ranks normally descend consecutively. Preserve a discontinuity or a
  // second authored segment on the same rank by starting another band.
  const firstFile = pieces.reduce((min, [x]) => Math.min(x, min), 0);
  const bands = [];
  let previousY, previousRank;
  for (const [x, y, codes] of rows) {
    if (y !== previousY - 1) {
      bands.push([y, []]);
      previousRank = null;
    }
    const gap = x - firstFile;
    const indent = gap === 0 ? "" : gap === 1 ? "." : `${gap}.`;
    const rank = indent + codes.join("").replace(/([A-Za-z])\1+/g, run => `${run.length}${run[0]}`);
    bands.at(-1)[1].push(rank === previousRank ? "" : rank);
    previousRank = rank;
    previousY = y;
  }
  return {...template, ...(firstFile < 0 ? {firstFile} : {}), bands: bands.map(([y, ranks]) => [y, ranks.join("/")])};
}

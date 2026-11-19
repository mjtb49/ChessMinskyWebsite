import {PIECE_CODES} from "../dist/template-rows.js";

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
  return {...template, rows: rows.map(([x, y, codes]) => {
    const runs = codes.join("").replace(/([A-Za-z])\1+/g, run => `${run.length}${run[0]}`);
    return [x, y, runs];
  })};
}

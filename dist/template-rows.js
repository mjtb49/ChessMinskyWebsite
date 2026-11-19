export const PIECE_CODES = {
  pawnsW: "P", pawnsB: "p", knightsW: "N", knightsB: "n",
  bishopsW: "B", bishopsB: "b", rooksW: "R", rooksB: "r",
  queensW: "Q", queensB: "q", kingsW: "K", kingsB: "k",
};
const piecesByCode = new Map(Object.entries(PIECE_CODES).map(([piece, code]) => [code, piece]));

// A row starts at its first occupied coordinate. A count repeats the next
// piece or empty square. Keep the authored piece order used to identify actors.
export function expandViewerTemplate({rows, ...template}) {
  const pieces = [];
  for (const [start, y, runs] of rows) {
    let x = start;
    for (const [, count, code] of runs.matchAll(/(\d*)([A-Za-z.])/g)) {
      const length = count ? Number(count) : 1;
      if (code !== ".") {
        const piece = piecesByCode.get(code);
        if (!piece) throw new Error(`Unknown piece code ${code} in ${template.source}`);
        for (let offset = 0; offset < length; offset++) pieces.push([x + offset, y, piece]);
      }
      x += length;
    }
  }
  return {...template, pieces};
}

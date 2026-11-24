export const PIECE_CODES = {
  pawnsW: "P", pawnsB: "p", knightsW: "N", knightsB: "n",
  bishopsW: "B", bishopsB: "b", rooksW: "R", rooksB: "r",
  queensW: "Q", queensB: "q", kingsW: "K", kingsB: "k",
};
const piecesByCode = new Map(Object.entries(PIECE_CODES).map(([piece, code]) => [code, piece]));

function unpackPieces(rows, bands, firstFile, source) {
  const pieces = [];
  function addRank(x, y, runs) {
    for (const [, count, code] of runs.matchAll(/(\d*)([A-Za-z.])/g)) {
      const length = count ? Number(count) : 1;
      if (code !== ".") {
        const piece = piecesByCode.get(code);
        if (!piece) throw new Error(`Unknown piece code ${code} in ${source}`);
        for (let offset = 0; offset < length; offset++) pieces.push([x + offset, y, piece]);
      }
      x += length;
    }
  }
  // Older cached catalogs supplied an explicit start square for each row.
  if (rows) {
    for (const [x, y, runs] of rows) addRank(x, y, runs);
  } else {
    for (const [top, ranks] of bands) {
      let y = top, previousRank;
      for (const rank of ranks.split("/")) {
        previousRank = rank || previousRank;
        addRank(firstFile, y--, previousRank);
      }
    }
  }
  return pieces;
}

export function expandViewerTemplate({rows, bands, firstFile = 0, ...template}) {
  // The initial view needs only a few templates. Keep the same pieces
  // array and its authored order for every consumer once first requested.
  Object.defineProperty(template, "pieces", {
    configurable: true,
    enumerable: true,
    get() {
      const pieces = unpackPieces(rows, bands, firstFile, template.source);
      Object.defineProperty(template, "pieces", {value: pieces, writable: true, enumerable: true, configurable: true});
      return pieces;
    },
  });
  return template;
}

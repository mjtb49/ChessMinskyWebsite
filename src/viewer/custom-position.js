import { machineFromData } from "../construction/machine-data.js";
import { createPieceLibrary } from "../construction/machine-pieces.js";
import { PipeMode, StateMachineBuilder } from "../construction/machine-builder.js";
import { addOverview, positionManifest, templateCatalog } from "../construction/web-position.js";
import { validateMachine } from "./custom-machines.js";

export async function createCustomPosition(input, id, pieces) {
  const definition = validateMachine(input);
  const library = await createPieceLibrary(async (source) => {
    if (!Object.hasOwn(pieces, source)) throw new Error(`Missing construction piece: ${source}`);
    return pieces[source];
  });
  const templates = templateCatalog(library);
  const chunkSize = 16384;
  const chunks = {};
  const metadata = {};
  const overview = { overviewComponents: [], overviewWalls: new Map(), kings: { white: [], black: [] }, maxComponentWidth: 0, maxComponentHeight: 0 };
  const builder = new StateMachineBuilder(machineFromData(definition), library, {
    log() {}, retainParts: false,
    onPart(part, partId, semantic) {
      const key = `${Math.floor(part.minX / chunkSize)},${Math.floor(part.minY / chunkSize)}`;
      const template = templates.index.get(part.type);
      (chunks[key] ??= []).push([partId, template, part.minX, part.minY]);
      const entry = metadata[key] ??= { components: 0, approximatePieces: 0 };
      entry.components++;
      entry.approximatePieces += part.type.pieceCount;
      overview.maxComponentWidth = Math.max(overview.maxComponentWidth, part.type.width);
      overview.maxComponentHeight = Math.max(overview.maxComponentHeight, part.type.height);
      for (const [coordinate, piece] of part.type.pieces) {
        if (piece !== "kingsW" && piece !== "kingsB") continue;
        const [x, y] = coordinate.split(",").map(Number);
        overview.kings[piece === "kingsW" ? "white" : "black"].push([part.minX + x, part.minY + y]);
      }
      addOverview.call(overview, part, template, semantic);
    },
  }).build({ pipeMode: PipeMode.COUNT, fiftyMoveRule: definition.fiftyMoveRule });
  const manifest = positionManifest({ id, label: definition.name, machine: definition.name, fifty: definition.fiftyMoveRule },
    builder, library, templates, overview, metadata, chunkSize);
  const order = ["halt", "increment", "readwhite", "jump if zero & decrement", "readblack"];
  manifest.stateNames = order.flatMap((type) => definition.states.filter(({ instruction }) => instruction[0] === type).map(({ name }) => name));
  manifest.generation.components = "browser-memory";
  return { manifest, templates: templates.data, chunks };
}

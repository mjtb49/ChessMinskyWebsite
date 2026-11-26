import { createCustomPosition } from "./custom-position.js";

self.onmessage = async ({ data: { definition, id } }) => {
  try {
    const response = await fetch(new URL("../data/builder-pieces.json", import.meta.url));
    if (!response.ok) throw new Error("Could not load the chess construction pieces. Try again.");
    const position = await createCustomPosition(definition, id, await response.json());
    self.postMessage({ position });
  } catch (error) { self.postMessage({ error: error.message }); }
};

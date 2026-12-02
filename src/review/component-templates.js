import {expandViewerTemplate} from "../chess/template-rows.js";

export async function loadReviewTemplates() {
  const response = await fetch(new URL("../data/viewer-templates.json", import.meta.url));
  if (!response.ok) throw new Error("Component templates could not be loaded.");
  return (await response.json()).map(expandViewerTemplate);
}

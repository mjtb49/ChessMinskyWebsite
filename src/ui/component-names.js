import {legacyComponentSource} from "../construction/component-sources.js";

// Keep friendly manuscript names separate from canonical filesystem names.
export function componentName(source = "component") {
  const name = legacyComponentSource(source).split("/").at(-1).replace(/\.txt$/i, "").trim();
  if (/^JZ(?: block)?$/i.test(name)) return "JZ block";
  if (/^Black input (?:gate|block)$/i.test(name)) return "Black input block";
  return name;
}

export function componentLabel(source = "component") {
  return [...legacyComponentSource(source).split("/").slice(0, -1), componentName(source)].join(" · ");
}

export function componentDisplayName(source = "component") {
  return componentName(source)
    .replace(/^Transition (?!Entrance|Exit)/i, "")
    .replace(/^Diagonal /i, "")
    .replace(/Pipe-[LR] \(leak\)/i, "Leaky Crossing")
    .replace(/State Block/i, "state")
    .replace(/\s+/g, " ")
    .trim();
}

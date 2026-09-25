// Source paths are stable construction/review identities; presentation uses
// the component's name independently of historical filenames.
export function componentName(source = "component") {
  const name = source.split("/").at(-1).replace(/\.txt$/i, "").trim();
  if (/^JZ(?: block)?$/i.test(name)) return "JZ block";
  if (/^Black input (?:gate|block)$/i.test(name)) return "Black input block";
  return name;
}

export function componentLabel(source = "component") {
  return [...source.split("/").slice(0, -1), componentName(source)].join(" · ");
}

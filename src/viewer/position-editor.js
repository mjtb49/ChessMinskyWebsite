import { buildCustomMachine, INSTRUCTIONS, MAX_STATES, validateMachine } from "./custom-machines.js";

const editorPhases = {
  editing:    { lockFields: false, canDismiss: true,  status: "" },
  validating: { lockFields: false, canDismiss: true,  status: "" },
  building:   { lockFields: true,  canDismiss: true,  status: "Building chess position…" },
  opening:    { lockFields: true,  canDismiss: false, status: "Opening position…" },
};

let editor;
export function setupPositionEditor(options) {
  // Concurrent copy/edit clicks share the form and its handlers. A failed
  // download can be retried on the next click.
  return editor ??= loadEditor(options).catch(error => {
    editor = null;
    throw error;
  });
}

async function loadEditor(options) {
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = new URL("../styles/position-editor.css", import.meta.url).href;
  const styled = new Promise((resolve, reject) => {
    stylesheet.onload = resolve;
    stylesheet.onerror = () => reject(new Error("Could not load the editor stylesheet."));
  });
  document.head.append(stylesheet);
  try {
    const form = fetch(new URL("./position-editor-form.html", import.meta.url)).then(response => {
      if (!response.ok) throw new Error("Could not load the position editor form.");
      return response.text();
    });
    const [html] = await Promise.all([form, styled]);
    document.getElementById("position-editor").innerHTML = html;
    return bindPositionEditor(options);
  } catch (error) {
    stylesheet.remove();
    throw error;
  }
}

function bindPositionEditor({ onSave }) {
  const dialog = document.querySelector("#position-editor");
  const form = document.querySelector("#position-editor-form");
  const fields = document.querySelector("#editor-fields");
  const list = document.querySelector("#editor-states");
  const initial = document.querySelector("#editor-start");
  const add = document.querySelector("#editor-add");
  const build = document.querySelector("#editor-build");
  const error = document.querySelector("#editor-error");
  const progress = document.querySelector("#editor-progress");
  let sequence = 0;
  let rows = [];
  let transaction = { phase: "editing" };
  let editingId = null;
  let populating = false;
  const closeButton = document.querySelector("#editor-close");
  const cancelButton = document.querySelector("#editor-cancel");

  function enterPhase(phase, controller = null) {
    transaction = { phase, controller };
    const { lockFields, canDismiss, status } = editorPhases[phase];
    fields.disabled = lockFields;
    build.disabled = lockFields;
    closeButton.disabled = !canDismiss;
    cancelButton.disabled = !canDismiss;
    progress.textContent = status;
  }

  function label(text, control) {
    const element = document.createElement("label");
    element.append(document.createTextNode(text), control);
    return element;
  }
  function select(options, value) {
    const element = document.createElement("select");
    element.required = true;
    element.replaceChildren(...options.map(([id, name]) => new Option(name, id)));
    element.value = value;
    return element;
  }
  function fillTarget(target, expanded, statesById) {
    const previous = target.value;
    const selected = statesById ? statesById.get(previous) : rows.find(row => row.id === previous);
    // Closed selectors retain just the placeholder and selected destination.
    // A rename updates only its incoming links, keeping other DOM nodes intact.
    if (!expanded && target.options[0]?.value === "" &&
        target.options.length === (selected ? 2 : 1) &&
        (!selected || target.options[1].value === selected.id)) {
      if (selected) {
        const name = selected.name.value.trim() || "Unnamed state";
        if (target.options[1].text !== name) target.options[1].text = name;
      }
      return;
    }
    const candidates = expanded ? rows : selected ? [selected] : [];
    target.replaceChildren(new Option("Choose state…", ""), ...candidates.map((row) => new Option(row.name.value.trim() || "Unnamed state", row.id)));
    target.value = selected ? previous : "";
  }
  function watchTarget(target) {
    // Keep large programs light: expand destinations only for the active control.
    target.addEventListener("focus", () => fillTarget(target, true));
    target.addEventListener("pointerdown", () => fillTarget(target, true));
    target.addEventListener("blur", () => fillTarget(target, false));
  }
  watchTarget(initial);
  function updateTargets() {
    if (populating) return;
    const statesById = new Map(rows.map(row => [row.id, row]));
    for (const target of [initial, ...rows.flatMap(row => row.targets)]) {
      fillTarget(target, target === document.activeElement, statesById);
    }
    rows.forEach((row) => { row.remove.disabled = rows.length === 1; });
    add.disabled = rows.length >= MAX_STATES;
  }
  function renderInstruction(row) {
    const type = row.type.value;
    const previous = row.targets.map((target) => target.value);
    row.targets = [];
    row.arguments.replaceChildren();
    if (type !== "halt" && type !== "readblack") row.arguments.append(label("Register", row.register));
    const branches = type === "halt" ? [] : type === "jump if zero & decrement" ? ["If zero →", "Otherwise, decrement →"] : ["Next state →"];
    branches.forEach((text, index) => {
      const value = previous[index] ?? row.id;
      const name = rows.find(({ id }) => id === value)?.name.value ?? "Choose state…";
      const target = select([[value, name]], value);
      watchTarget(target);
      row.targets.push(target);
      row.arguments.append(label(text, target));
    });
    row.help.textContent = INSTRUCTIONS.find(([value]) => value === type)[2];
    updateTargets();
  }
  function addState(state = null) {
    const id = String(++sequence);
    const element = document.createElement("div"); element.className = "editor-state";
    const heading = document.createElement("div"); heading.className = "editor-state-controls";
    let defaultName = `Z${id}`;
    while (rows.some((row) => row.name.value === defaultName)) defaultName = `Z${++sequence}`;
    const name = document.createElement("input"); name.value = state?.name ?? defaultName; name.required = true; name.maxLength = 40;
    const type = select(INSTRUCTIONS.map(([value, title]) => [value, title]), state?.instruction[0] ?? "increment");
    const register = select([["0", "R1"], ["1", "R2"], ["2", "R3"]], state?.instruction.length >= 3 ? state.instruction[1] : "0");
    const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Remove";
    const args = document.createElement("div"); args.className = "editor-state-arguments";
    const help = document.createElement("p"); help.className = "editor-note";
    const row = { id, element, name, type, register, remove, arguments: args, help, targets: [] };
    heading.append(label("State name", name), label("Instruction", type), remove);
    element.append(heading, args, help);
    rows.push(row); list.append(element); renderInstruction(row);
    if (rows.length === 1) { initial.replaceChildren(new Option(name.value, id)); initial.value = id; }
    name.addEventListener("input", updateTargets);
    type.addEventListener("change", () => renderInstruction(row));
    remove.addEventListener("click", () => {
      rows = rows.filter((candidate) => candidate !== row); element.remove(); updateTargets(); add.focus();
    });
    return row;
  }
  function reset() {
    form.reset(); sequence = 0; rows = []; list.replaceChildren(); addState();
    error.hidden = true;
  }
  function show({ definition = null, id = null, copy = false } = {}) {
    if (transaction.phase !== "editing") return;
    if (definition) definition = validateMachine(definition);
    reset(); editingId = id;
    if (definition) {
      populating = true;
      try {
        sequence = 0; rows = []; list.replaceChildren();
        for (const state of definition.states) addState(state);
        const ids = new Map(rows.map((row) => [row.name.value, row.id]));
        rows.forEach((row, index) => {
          const instruction = definition.states[index].instruction;
          const links = instruction.slice(instruction[0] === "readblack" ? 1 : 2);
          row.targets.forEach((target, branch) => {
            const name = links[branch][0];
            target.replaceChildren(new Option(name, ids.get(name))); target.value = ids.get(name);
          });
        });
        initial.replaceChildren(new Option(definition.start, ids.get(definition.start))); initial.value = ids.get(definition.start);
        document.querySelector("#editor-name").value = copy ? `${definition.name.slice(0, 73)} (copy)` : definition.name;
        document.querySelector("#editor-fifty").checked = definition.fiftyMoveRule;
        definition.registers.forEach(([, value], index) => { form.elements[`register-${index}`].value = String(value); });
      } finally { populating = false; }
      updateTargets();
    }
    document.querySelector("#position-editor-title").textContent = id ? "Edit Position" : copy ? "Copy Position" : "Create New Position";
    document.querySelector("#position-editor-note").textContent = id
      ? "Saving rebuilds this position with your changes and starts a new game. Saved only in this browser."
      : copy ? "Make an independent copy of the initial position. The original stays unchanged. Saved only in this browser."
        : "Saved only in this browser. Clearing browser data removes your positions.";
    build.textContent = id ? "Save & rebuild position" : copy ? "Build copied position" : "Build chess position";
    dialog.showModal(); dialog.scrollTop = 0;
    document.querySelector("#editor-name").focus();
  }
  function dismiss(event) {
    if (!editorPhases[transaction.phase].canDismiss) {
      event?.preventDefault();
      return;
    }
    transaction.controller?.abort();
    // Escape closes the native dialog through its default cancel action.
    if (!event) dialog.close();
  }
  add.addEventListener("click", () => addState().name.focus());
  closeButton.addEventListener("click", () => dismiss());
  cancelButton.addEventListener("click", () => dismiss());
  dialog.addEventListener("cancel", dismiss);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (transaction.phase !== "editing") return;
    enterPhase("validating");
    error.hidden = true;
    const stateName = (id) => rows.find((row) => row.id === id)?.name.value.trim();
    try {
      const definition = validateMachine({
        name: document.querySelector("#editor-name").value,
        start: stateName(initial.value),
        registers: [0, 1, 2].map((index) => [String(index), Number(form.elements[`register-${index}`].value)]),
        fiftyMoveRule: document.querySelector("#editor-fifty").checked,
        states: rows.map((row) => ({ name: row.name.value.trim(), instruction: [row.type.value,
          ...(!["halt", "readblack"].includes(row.type.value) ? [row.register.value] : []),
          ...row.targets.map((target) => [stateName(target.value)])] })),
      });
      const controller = new AbortController();
      enterPhase("building", controller);
      const id = editingId ?? `custom-${crypto.randomUUID()}`;
      const position = await buildCustomMachine(definition, id, controller.signal);
      enterPhase("opening");
      await onSave({ id, definition }, position, { editing: editingId !== null });
      dialog.close(); reset();
    } catch (failure) {
      if (failure.name !== "AbortError") { error.textContent = failure.message; error.hidden = false; }
    } finally {
      enterPhase("editing");
    }
  });
  return { get open() { return dialog.open; }, show };
}

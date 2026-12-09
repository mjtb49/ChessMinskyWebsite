// The panel shows four rows. Keep a few more mounted so short scrolls don't
// need a DOM update. The game owns the complete, undoable move history.
const visible = 4;
const buffer = 12;
const windowSize = visible + 2 * buffer;
// Browsers cap element heights in pixels. Keep distant scroll ranges within
// that limit even when a history contains millions of plies.
const maxSpacer = 131072;

export function attachMoveHistory(list) {
  let history = [], length = -1, tail;
  let first = 0, before = 0, after = 0;
  const rows = new Map();

  function show(start) {
    const end = Math.min(start + windowSize, length);
    for (const [index, row] of rows) {
      if (index >= start && index < end && row.move === history[index]) continue;
      row.element.remove();
      rows.delete(index);
    }
    let next = null;
    for (let i = end - 1; i >= start; i--) {
      let row = rows.get(i);
      if (!row) {
        const move = history[i], element = list.ownerDocument.createElement("li");
        element.textContent = `${move.from.join(",")} → ${move.to.join(",")}${move.captured ? " ×" : ""}`;
        element.setAttribute("aria-posinset", i + 1);
        list.insertBefore(element, next);
        rows.set(i, row = {move, element});
      }
      if (row.element.getAttribute("aria-setsize") !== String(length))
        row.element.setAttribute("aria-setsize", length);
      next = row.element;
    }
    first = start;
    before = Math.min(start, maxSpacer);
    after = Math.min(length - end, maxSpacer);
    list.start = start + 1;
    list.style.setProperty("--history-before", before);
    list.style.setProperty("--history-after", after);
  }

  list.addEventListener("scroll", () => {
    if (length <= windowSize) return;
    const height = list.firstElementChild.getBoundingClientRect().height;
    if (!height) return;
    const position = list.scrollTop / height;
    const local = position - before;
    if (local >= 0 && local + visible <= rows.size) return;
    // Inside the buffer and for small scrolls, each row is one physical ply.
    // A long scrollbar drag into a compressed spacer spans its entire range.
    let target = first + local;
    if (local < -buffer && before < first)
      target = position * first / before;
    const end = first + rows.size;
    if (local > rows.size + buffer && after < length - end) {
      const lastVisible = length - visible;
      target = end + (local - rows.size) * (lastVisible - end) / (after - visible);
    }
    target = Math.max(0, Math.min(target, length - visible));
    const start = Math.max(0, Math.min(Math.floor(target) - buffer, length - windowSize));
    show(start);
    const top = (before + target - start) * height;
    if (Math.abs(list.scrollTop - top) >= 1) list.scrollTop = top;
  });

  return function update(moves) {
    if (history === moves && length === moves.length && tail === moves.at(-1)) return;
    if (length <= 0) list.replaceChildren();
    history = moves;
    length = moves.length;
    tail = moves.at(-1);
    show(Math.max(0, length - windowSize));
    if (!length) {
      const empty = list.ownerDocument.createElement("li");
      empty.className = "empty";
      empty.textContent = "No moves played yet.";
      list.append(empty);
    }
    list.scrollTop = list.scrollHeight;
  };
}

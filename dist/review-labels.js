// Keep the subject first so a narrow selector still identifies its choice.
// Counts are supplied by the caller: sampled records must never replace full
// audit totals merely because both are displayed in a menu.
export function reviewOptionLabel(title,counts=null) {
  return counts===null||counts===undefined||counts===""?String(title):`${title} (${counts})`;
}

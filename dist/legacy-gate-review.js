export const legacyGateFingerprint="6ba6b025110b1c1f56eaeceed5446a959452280a38e196cc021ca14ab5ce6250";

// The old combined fixture remains an archive only. Its coordinate translation
// was valid before component redesign, but the new gate has different geometry
// and pawn identities. Even a surviving white pawn at an old coordinate is not
// evidence that the author's ignorable-pawn annotation applies to that pawn.
// Keep this compatibility hook for the UI without migrating any old markings.
export async function gateAnnotationDefaults() {
  return null;
}

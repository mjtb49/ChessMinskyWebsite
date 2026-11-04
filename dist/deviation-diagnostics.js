const square=point=>Array.isArray(point)&&point.length===2&&point.every(Number.isSafeInteger);
const words=value=>String(value).replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[-_]/g," ");

// These categories describe initial boards only. They must never be mixed
// with tested Black replies or successful release continuations.
export function setupInventoryExplanation(inventory) {
  const total=inventory?.configurations??inventory?.interiorConfigurations;
  if(!Number.isFinite(total))return "";
  const count=value=>value.toLocaleString(),parts=[`Initial setup inventory: ${count(total)} configurations.`];
  if(Number.isFinite(inventory.safeInitialSquares)&&Number.isFinite(inventory.attackedInitialSquares))
    parts.push(`Queen attack check: ${count(inventory.safeInitialSquares)} initially unattacked, ${count(inventory.attackedInitialSquares)} attacked.`);
  if(Number.isFinite(inventory.invariantValidInitialSetups)&&Number.isFinite(inventory.invariantInvalidInitialSetups))
    parts.push(`Original immobility/identity check: ${count(inventory.invariantValidInitialSetups)} valid, ${count(inventory.invariantInvalidInitialSetups)} invalid.`);
  const fields=["confinementValidInitialSetups","confinementInvalidInitialSetups","confinementContextInitialSetups"];
  if(fields.every(field=>Number.isFinite(inventory[field]))){
    const [valid,invalid,context]=fields.map(field=>inventory[field]);
    parts.push(`Blue-entry and original-edge check: ${count(valid)} valid, ${count(invalid)} violations, ${count(context)} requiring context.`);
    if(valid+invalid+context!==total)parts.push("The saved confinement counts do not sum to the recorded setup inventory.");
  }else parts.push("Current blue-entry and original-edge setup counts were not recorded.");
  const unexpanded=inventory.unexpandedContinuations??inventory.unexpandedInteriorContinuations;
  if(Number.isFinite(unexpanded))parts.push(`${count(unexpanded)} continuations were not expanded by this setup inventory.`);
  parts.push("These checks overlap and must not be added together. A valid initial setup is not a successful queen-release continuation.");
  return parts.join(" ");
}

// Shared plain-language evidence labels. These describe recorded diagnostics;
// rendering a possible move never inserts it into the played witness.
export function releaseSafetyObstacle(violation) {
  const pieceName=piece=>words((piece??"piece").replace(/[WB]$/,"").replace(/s$/,""));
  const position=at=>square(at)?`(${at})`:"an unknown square";
  const name=pieceName(violation.piece),actor=`Black ${name} at ${position(violation.from)}`;
  if(["black-piece-can-reach-other-interior","black-piece-crossed-interior","black-piece-in-other-interior"].includes(violation.kind)){
    const original=`Original Black ${name} from ${position(violation.origin)}`,ownership=`Original interior: ${violation.fromArea??"unknown"}; target interior: ${violation.toArea??"unknown"}.`;
    if(violation.kind==="black-piece-crossed-interior")return `${original} actually crossed from ${position(violation.move?.from??violation.from)} to ${position(violation.to)}. ${ownership} A later capture or return cannot erase this crossing.`;
    if(violation.kind==="black-piece-in-other-interior")return `${original} occupies ${position(violation.to)} in another original interior. ${ownership} No extra move is added to the witness.`;
    return `${original}, now at ${position(violation.from)}, has a legal move to ${position(violation.to)} in another original interior. ${ownership} With Black next to move, this available target is forbidden before the move is played; the target move is not added to the witness. White-to-move positions instead check actual crossing and occupancy until White responds. Register queens are exempt.`;
  }
  if(violation.kind==="black-piece-on-entrance-ray")return `${actor} actually occupies blue entrance square ${position(violation.to??violation.from)}. This local Black non-pawn may not enter blue, even if White could recapture it next. Register queens, the original Crossing rook and original Bishop Lock bishop are exempt.`;
  if(violation.kind==="black-pawn-survived-entrance")return `${actor} remains on blue entrance square ${position(violation.to??violation.from)}. This Black pawn entering blue must be captured by White's very next move. Original pawns of all four Pipe-L/Pipe-R variants are blue-exempt, as are BLACK-input pawns on (35,78) and the original pawn (35,80) on (35,79).`;
  if(violation.kind==="black-piece-reached-component-boundary"){
    const owner=violation.owner,bounds=owner?` (x=${owner.minX}..${owner.maxX}, y=${owner.minY}..${owner.maxY})`:"";
    const arrival=violation.move?`Its actual move ${position(violation.move.from)} to ${position(violation.move.to)} reached`:
      violation.setup?`The authored setup places it at ${position(violation.to??violation.from)} on or beyond`:`It actually reached ${position(violation.to??violation.from)} on or beyond`;
    if(violation.requiresAdjoiningGeometry)return `Original Black ${name} from ${position(violation.origin)}: the recorded local move to ${position(violation.to)} reaches its original component edge${bounds}, but its path requires missing adjoining geometry. This is a context obligation, not a verified edge-arrival counterexample.`;
    return `Original Black ${name} from ${position(violation.origin)}: ${arrival} its original component edge${bounds}. `+
      (violation.setup?"This is a setup violation; no move is added to the witness.":"The arrival fails before White responds; a later capture or return cannot erase it.")+
      (violation.piece==="pawnsB"?" Pawn boundaries apply only to top/bottom; lateral edges are allowed.":"")+" A merely available future edge move is allowed.";
  }
  if(violation.kind==="black-piece-can-reach-component-boundary"){
    const owner=violation.owner,bounds=owner?` (x=${owner.minX}…${owner.maxX}, y=${owner.minY}…${owner.maxY})`:"";
    return `${actor} ${violation.requiresAdjoiningGeometry?"has a possible move":"has a legal move"} to ${position(violation.to)} on or beyond its original component edge${bounds}. `+
      "This Black move was not played. This historical hypothetical-edge criterion is superseded: the current rule requires an actual Black arrival. "+(owner?.source?`Original component: ${owner.source}. `:"")+
      (violation.requiresAdjoiningGeometry?"Empty squares outside the supplied components require adjoining geometry before this access can be established.":"");
  }
  if(violation.kind==="black-component-owner-unknown")return `The original component of ${actor} is unknown; its edge arrivals require additional component information.`;
  if(violation.kind==="black-component-actor-identity-unknown")return `The original Black ${name} from ${position(violation.origin)} cannot be identified; its component-edge arrivals cannot be established.`;
  if(violation.kind==="gate-bishop-can-reach-entrance") {
    const bishop=`Original Black gate bishop from ${position(violation.origin)}, now at ${position(violation.from)}`;
    if(violation.onEntrance)return `${bishop}, occupies blue entrance square ${position(violation.to)}.`;
    const path=(violation.path??[violation.from,violation.to]).map(position).join(" → ");
    return `${bishop}, ${violation.requiresAdjoiningGeometry?"has a possible move":"has a legal move"} to blue entrance square ${position(violation.to)}. `+
      `Threat path: ${path}. This Black move was not played. This is a historical target diagnostic; the current blue rule permits an available move unless Black actually enters blue.`+
      (violation.requiresAdjoiningGeometry?" Empty squares on this path lie outside the supplied components; adjoining geometry is required to establish access.":"");
  }
  if(violation.kind==="halt-rook-left-shuffle")return `The original HALT rook may move only between (25,20) and (25,19). `+
    (violation.move?`Its recorded move ${position(violation.move.from)} → ${position(violation.move.to)} left that pair; a later return does not erase the departure.`:
      `Its position ${position(violation.from)} is outside that pair.`);
  if(violation.kind==="defended-gate-bishop-capture") {
    const defenders=(violation.defenders??[]).map(defender=>`Black ${pieceName(defender.piece)} at ${position(defender.from)}`).join(", ");
    return `White ${name} from ${position(violation.from)} may not capture the defended gate bishop on ${position(violation.to)}`+
      (square(violation.origin)?` (original bishop square ${position(violation.origin)})`:"")+". "+
      (defenders?`Defenders after the capture: ${defenders}.`:"The capture is forbidden because the bishop is defended.");
  }
  if(violation.kind==="release-actor-identity-unknown")return `The original Black ${name} at ${position(violation.origin)} cannot be identified in this position.`;
  if(violation.kind==="halt-king-left-shuffle")return `The HALT king at ${position(violation.from)} left its two permitted waiting squares without an immediate White capture.`;
  if(violation.kind==="initially-immobile-black-piece-moved")return `The initially immobile Black ${name} has moved from its original square ${position(violation.origin)} to ${position(violation.from)}.`;
  if(["initially-immobile-black-piece-mobile","initially-immobile-black-piece-released"].includes(violation.kind)) {
    const target=violation.to??violation.destinations?.[0]??violation.moves?.[0]?.to;
    return `The initially immobile Black ${name}, originally at ${position(violation.origin)} and now at ${position(violation.from)}, `+
      (square(target)?`has a legal move to ${position(target)}.`:"has gained a legal move.");
  }
  return violation.kind==="state-queen-capturable"?`${actor} could capture the state queen on (${violation.to}).`:
    violation.kind==="black-piece-can-reach-entrance"?`${actor} could reach the entrance square (${violation.to}).`:
    violation.kind==="black-piece-needs-neighbor-context"?`${actor} could leave the fixture via (${violation.to}); adjoining geometry is required.`:
    `${words(violation.kind)}: ${actor}, target (${violation.to}).`;
}

// A guardian veto is evidence about an unplayed two-move alternative. Keep
// that conditional board separate from the actual board shown by the replay.
export function guardianRejectionDiagnostic(record,formatMove) {
  const analysis=record?.analysis,rejection=analysis?.guardianRejection??
    (record?.guardianCaptureRejected||analysis?.stage==="guardian-reply-safety"?analysis:null);
  if(!rejection?.rejectedCandidate)return null;
  const next=rejection.blackReply;
  const note=`Rejected guardian capture, not played: ${formatMove({...rejection.rejectedCandidate,side:"W"})}. `+
    (next?`Hypothetical Black reply after that capture: ${formatMove({...next,side:"B"})}. Neither move was played or added to the witness. The violation below belongs to that hypothetical position, not the displayed board.`:
      "This candidate was not added to the witness. Its rejection does not rule out every other White strategy.");
  const violations=rejection.violations??analysis?.violations??[];
  return {note,obstacles:violations.map(violation=>(next?"Hypothetical result after those two unplayed moves: ":"")+releaseSafetyObstacle(violation))};
}

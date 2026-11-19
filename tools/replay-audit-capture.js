import {blackDefendersAfterWhiteCapture,checkReleaseMove} from "../dist/release-invariants.js";
import {trackReleaseInvariantActors} from "../dist/release-actor-tracking.js";
import {isAuthoredWhiteCapture} from "../dist/white-guardian-exceptions.js";

// Retained witnesses are checked under the policy that actually generated them.
// Through version 12 even an original mobile companion's defense was binding.
export function checkRecordedReleaseMove(board,move,options,whitePolicyVersion) {
  const baseline=options.baseline;
  if(whitePolicyVersion<14&&baseline.unrestrictedCaptureSquares?.length)
    options={...options,baseline:{...baseline,unrestrictedCaptureSquares:[]}};
  const checked=checkReleaseMove(board,move,options);
  if(whitePolicyVersion>=13||checked.violations.some(v=>v.kind==="defended-gate-bishop-capture")||!move.piece?.endsWith("W")||board.get(move.to.join())!=="bishopsB")return checked;
  const actual={...move,captured:"bishopsB"};
  if(isAuthoredWhiteCapture(actual,options.baseline.captureExceptions))return checked;
  const actors=trackReleaseInvariantActors(options.baseline.gateActors,options.actorLocations,options.history);
  const target=actors.find(actor=>actor.at?.join()===move.to.join());
  if(!target)return checked;
  const defenders=blackDefendersAfterWhiteCapture(board,actual);
  if(!defenders.length)return checked;
  return {ok:false,violations:[{kind:"defended-gate-bishop-capture",origin:target.actor.origin,from:move.from,to:move.to,
    piece:move.piece,captured:actual.captured,defenders},...checked.violations]};
}

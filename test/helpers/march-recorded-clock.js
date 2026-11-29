import assert from "node:assert/strict";
import {MARCH_CLOCK_RESET_HALFMOVES} from "../../src/march/victory-march.js";

// These published games have a reset available whenever it is due. The
// recorded opening and the first native queen's move precede the march policy.
export function assertRecordedMarchClock(moves,activationPly) {
  assert.ok(Number.isSafeInteger(activationPly) && activationPly>0 && activationPly<=moves.length);
  for (let i=activationPly-1;i<moves.length;i++) {
    const move=moves[i];
    assert.ok(move.halfmoveClock<100,`The game reached the draw limit on ply ${i+1}`);
    if (i>=activationPly && move.piece.endsWith("W") && moves[i-1].halfmoveClock>=MARCH_CLOCK_RESET_HALFMOVES) {
      assert.ok(move.piece==="pawnsW" || move.captured,`White played a quiet move instead of a reset on ply ${i+1}`);
      assert.equal(move.halfmoveClock,0,`White missed the available reset on ply ${i+1}`);
    }
  }
}

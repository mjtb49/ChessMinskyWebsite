// Both lower ports are shared by every diagonal turn, merger and crossing.
// Directions here follow the pawn chain upwards, even on a descending route.
export const lowerDiagonalPorts = Object.fromEntries(
  ["crossing","diagonal_turn_l","diagonal_turn_r","diagonal_merger_l","diagonal_merger_r"]
    .map(name=>["transitions/"+name+".txt",[{at:[0,0],dx:1},{at:[43,1],dx:-1}]]));

// Upper diagonal ports copied from data/components/Transitions flags.
// Tests compare these with the source flags; no exits inferred from bounds.
export const diagonalPawnPorts = {
  "transitions/crossing.txt": [
    {
      "at": [
        0,
        44
      ],
      "direction": [
        -1,
        1
      ],
      "id": "path:northwest:0,44"
    },
    {
      "at": [
        43,
        43
      ],
      "direction": [
        1,
        1
      ],
      "id": "path:northeast:43,43"
    }
  ],
  "transitions/diagonal_merger_l.txt": [
    {
      "at": [
        43,
        43
      ],
      "direction": [
        1,
        1
      ],
      "id": "pathEntrance:southwest:43,43"
    }
  ],
  "transitions/diagonal_merger_r.txt": [
    {
      "at": [
        0,
        44
      ],
      "direction": [
        -1,
        1
      ],
      "id": "pathEntrance:southeast:0,44"
    }
  ],
  "transitions/transition_entrance_l_with_white_input.txt": [
    {
      "at": [
        0,
        57
      ],
      "direction": [
        -1,
        1
      ],
      "id": "pathExit:northwest:0,57"
    }
  ],
  "transitions/transition_entrance_l.txt": [
    {
      "at": [
        0,
        57
      ],
      "direction": [
        -1,
        1
      ],
      "id": "pathExit:northwest:0,57"
    }
  ],
  "transitions/transition_entrance_r_with_white_input.txt": [
    {
      "at": [
        43,
        56
      ],
      "direction": [
        1,
        1
      ],
      "id": "pathExit:northeast:43,56"
    }
  ],
  "transitions/transition_entrance_r.txt": [
    {
      "at": [
        43,
        56
      ],
      "direction": [
        1,
        1
      ],
      "id": "pathExit:northeast:43,56"
    }
  ],
  "transitions/transition_exit_with_white_input.txt": [
    {
      "at": [
        43,
        26
      ],
      "direction": [
        1,
        1
      ],
      "id": "pathEntrance:southwest:43,26"
    },
    {
      "at": [
        0,
        27
      ],
      "direction": [
        -1,
        1
      ],
      "id": "pathEntrance:southeast:0,27"
    }
  ],
  "transitions/transition_exit_l_with_white_input.txt": [
    {
      "at": [
        0,
        27
      ],
      "direction": [
        -1,
        1
      ],
      "id": "pathEntrance:southeast:0,27"
    }
  ],
  "transitions/transition_exit_l.txt": [
    {
      "at": [
        0,
        27
      ],
      "direction": [
        -1,
        1
      ],
      "id": "pathEntrance:southeast:0,27"
    }
  ],
  "transitions/transition_exit_r_with_white_input.txt": [
    {
      "at": [
        43,
        26
      ],
      "direction": [
        1,
        1
      ],
      "id": "pathEntrance:southwest:43,26"
    }
  ],
  "transitions/transition_exit_r.txt": [
    {
      "at": [
        43,
        26
      ],
      "direction": [
        1,
        1
      ],
      "id": "pathEntrance:southwest:43,26"
    }
  ],
  "transitions/transition_exit.txt": [
    {
      "at": [
        43,
        26
      ],
      "direction": [
        1,
        1
      ],
      "id": "pathEntrance:southwest:43,26"
    },
    {
      "at": [
        0,
        27
      ],
      "direction": [
        -1,
        1
      ],
      "id": "pathEntrance:southeast:0,27"
    }
  ]
};

export const BISHOP_LOCK_SOURCE = "transitions/bishop_lock.txt";
const pipeCrossingSources = new Set(["l_leak","l_no_leak","r_leak","r_no_leak"]
  .map(name=>`misc/pipe_${name}.txt`));

export function supportsPawnChainReview(catalogue) {
  return Boolean(catalogue.pawnChainReview || catalogue.componentSource?.startsWith("transitions/") || pipeCrossingSources.has(catalogue.componentSource));
}

export function captureReviewOptions(catalogue,pieces,ignoredBlack=[]) {
  const ignoredBlackPawns=[...ignoredBlack];
  return supportsPawnChainReview(catalogue)
    ? {...pawnChainOptions(catalogue,pieces),...(ignoredBlackPawns.length?{ignoredBlackPawns}:{})}
    : ignoredBlackPawns.length ? {analyzeChains:false,ignoredBlackPawns} : null;
}

// Existing down-left closure, in the same shifted frame as the review board.
export function reviewBishopLock(catalogue) {
  const offset=catalogue.route?.sourceOffset ?? [0,0];
  return {from:[5-offset[0],9-offset[1]],to:[4-offset[0],8-offset[1]]};
}

export function pawnChainOptions(catalogue, pieces) {
  const offset = catalogue.route?.sourceOffset ?? [0,0];
  let ports = diagonalPawnPorts[catalogue.componentSource] ?? [];
  if (catalogue.route?.repeat?.[1] === 1 && Math.abs(catalogue.route.repeat[0]) === 1) {
    const at = catalogue.route.from[1] > catalogue.route.to[1] ? catalogue.route.from : catalogue.route.to;
    ports = [{at:at.map((v,i)=>v+offset[i]),direction:catalogue.route.repeat,id:"repeated-diagonal:upper-end"}];
  }
  const board = new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const pawnWallContinuations=[];
  // Source-local upper vertical ports. Never infer a wall from an arbitrary
  // exposed pawn or the viewport bounds. Both final pipe quanta must be intact.
  const upper = pipeCrossingSources.has(catalogue.componentSource)
    ? [catalogue.componentSource==="misc/pipe_r_leak.txt" ? 19 : 11,37]
    : catalogue.componentSource===BISHOP_LOCK_SOURCE ? [4,17] : null;
  if (upper) for(const dx of [-1,1]) {
    const x=upper[0]+dx-offset[0], y=upper[1]-offset[1];
    const required=[[x,y,"pawnsW"],[x,y-1,"pawnsW"]];
    if(required.every(([x,y,p])=>board.get(`${x},${y}`)===p))
      pawnWallContinuations.push({x,startY:y+1,required});
  }
  const virtualPieces = [], handoffs = [];
  for (const port of ports) {
    const at = port.at.map((v,i)=>v-offset[i]);
    const from = [at[0],at[1]+1], to = [at[0],at[1]+2];
    // Require the real terminal quantum; never invent a missing component pawn.
    if (board.get(from.join(",")) !== "pawnsW") continue;
    const collar = [1,2].flatMap(n=>[[at[0]+n*port.direction[0],at[1]+n+1,"pawnsW"],[at[0]+n*port.direction[0],at[1]+n+2,"pawnsB"]]);
    if (collar.some(([x,y])=>board.has(`${x},${y}`) || virtualPieces.some(p=>p[0]===x&&p[1]===y))) continue;
    virtualPieces.push(...collar);
    handoffs.push({id:`${catalogue.componentSource} / ${port.id}`,from,to,direction:port.direction,required:collar,
      obligation:"Continue this forced pawn chain at the receiving component's lower diagonal port; not yet certified."});
  }
  // In a lock fixture the first waiting tempo really closes this bishop on
  // the analyzed board. Only subsequent king waits are external.
  const waitingLock = catalogue.componentSource === BISHOP_LOCK_SOURCE
    ? reviewBishopLock(catalogue) : {external:true};
  if (catalogue.componentSource === BISHOP_LOCK_SOURCE)
    waitingLock.closed = board.get(waitingLock.to.join(",")) === "bishopsB";
  return {virtualPieces,handoffs,pawnWallContinuations,allowWaiting:true,waitingLock,externalGuards:catalogue.externalGuards??[],contextBoundary:catalogue.contextBoundary,
    ...(catalogue.sequenceBounds ? {sequenceBounds:catalogue.sequenceBounds} : {})};
}

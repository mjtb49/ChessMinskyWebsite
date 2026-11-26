import {WHITE_RELEASE_ROUTES} from "./white-release-routes.js";

const sources=new Map();
const moveKey=move=>[...move.from,...move.to,move.piece].join();
const unpack=([x,y,u,v,piece,captured])=>({from:[x,y],to:[u,v],piece,captured:captured??null});

// The route book contains physical White moves. An entry later in a route is
// useful after a detour as well as when the reviewer starts at an interior stop.
function routeIndex(source){
  if(sources.has(source))return sources.get(source);
  const index=new Map();
  for(const packed of WHITE_RELEASE_ROUTES[source]??[]){
    const route=packed.map(unpack);
    for(let i=0;i<route.length;i++){
      const key=moveKey(route[i]);
      if(!index.has(key))index.set(key,[]);
      index.get(key).push({route,index:i});
    }
  }
  sources.set(source,index);
  return index;
}

export function recordedSuffixes(source,first){
  return (routeIndex(source).get(moveKey(first))??[]).map(({route,index})=>route.slice(index));
}

// A bishop or its pawn guard can interrupt an existing release. These
// short physical alternatives are checked against the current board only
// when the saved response cannot be played safely.
const entranceEvasion=[
  [10,25,11,24,"queensW"],[12,24,12,25,"pawnsW"],[12,23,12,24,"pawnsW"],[11,22,12,23,"queensW"],
];
const leftDiagonal=[
  [22,12,24,14,"queensW","pawnsB"],[20,7,20,8,"pawnsW"],[21,6,20,7,"queensW"],
];
const rightDiagonal=[
  [24,10,26,12,"queensW"],[24,9,24,10,"pawnsW"],[24,8,24,9,"pawnsW"],
  [24,7,24,8,"pawnsW"],[23,6,24,7,"queensW"],
];
const entranceFile=[
  [27,10,26,10,"queensW"],[27,9,27,10,"pawnsW"],[26,8,27,9,"bishopsW"],[26,7,26,8,"queensW"],
];
// Both hands and input variants share the incoming and h27 wall geometry.
const file25=[
  [25,9,25,10,"pawnsW"],[25,8,25,9,"pawnsW"],[26,7,25,8,"queensW"],
];
const file27=[
  [27,9,27,10,"pawnsW"],[26,8,27,9,"bishopsW"],[26,7,26,8,"queensW"],
];
const file29=[
  [29,9,29,10,"pawnsW"],[28,8,29,9,"bishopsW"],[27,7,28,8,"queensW"],
];
const capture27=[25,10,27,10,"queensW","pawnsB"],capture29=[27,10,29,10,"queensW","pawnsB"];
const entranceRecoveries=[entranceEvasion,entranceFile,[
  [10,25,11,25,"queensW"],[10,24,10,25,"pawnsW"],[9,23,10,24,"bishopsW"],[9,22,9,23,"queensW"],
],[capture27,...file25],[capture27,capture29,...file25],
  [capture27,capture29,[29,10,25,10,"queensW"],...file29],
  [[24,9,24,10,"queensW"],...file25],[[24,9,23,9,"queensW","pawnsB"],...file25],
  [[24,9,23,8,"queensW","pawnsB"],...file25.slice(1)],
  [[24,9,23,10,"queensW"],...file25.slice(1)],[[25,10,26,9,"queensW"],...file29],
  [[29,10,31,10,"queensW","pawnsB"],[31,10,23,18,"queensW","pawnsB"],
    [31,9,31,10,"pawnsW"],[31,8,31,9,"pawnsW"],[30,7,31,8,"queensW"]],
];
const recoveries={
  "transitions/transition_entrance_l.txt":entranceRecoveries,
  "transitions/transition_entrance_l_with_white_input.txt":entranceRecoveries,
  "transitions/transition_entrance_r.txt":entranceRecoveries,
  "transitions/transition_entrance_r_with_white_input.txt":entranceRecoveries,
  "transitions/diagonal_turn_l.txt":[leftDiagonal],"transitions/diagonal_merger_l.txt":[leftDiagonal],
  "transitions/diagonal_turn_r.txt":[rightDiagonal],"transitions/diagonal_merger_r.txt":[rightDiagonal],
  "state_blocks/black_input_gate.txt":[[[30,42,30,43,"pawnsW"],[29,41,30,42,"queensW"]]],
};
export function recordedRecoveries(source,queen,cleared,board,history=[]){
  const routes=recoveries[source]??[],suffixes=[];
  for(const route of routes){
    for(let i=0;i<(routes===entranceRecoveries?route.length-1:1);i++){
      const [x,y,,,piece]=route[i];
      if(queen?piece==="queensW"&&queen[0]===x&&queen[1]===y:piece==="pawnsW"&&i===0)
        suffixes.push(route.slice(i).map(unpack));
    }
  }
  // A bishop detour can leave the state queen elsewhere while a wall pawn
  // already has a vacancy. Keep the recorded blocker moves independently of
  // the queen which opened the file, and validate them on this board.
  if(routes===entranceRecoveries && queen && cleared){
    for(const file of [file25,file27,file29]){
      for(let i=0;i<file.length-1;i++){
        if(cleared.has(file[i].slice(2,4).join()))suffixes.push(file.slice(i).map(unpack));
      }
    }
  }
  // A mandatory guardian reply can interrupt the line after the first wall
  // pawn has advanced. Resume from the vacancy actually left on the board.
  if(routes!==entranceRecoveries || !board)return suffixes;
  return suffixes.map(sequence=>sequence.filter(move=>move.piece==="queensW" ||
    board.get(move.to.join())!==move.piece || !history.some(played=>played.piece===move.piece &&
      played.from?.[0]===move.from[0] && played.from[1]===move.from[1] &&
      played.to?.[0]===move.to[0] && played.to[1]===move.to[1])));
}

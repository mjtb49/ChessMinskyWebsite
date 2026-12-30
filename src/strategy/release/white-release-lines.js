import {componentLineBindings} from "../../playback/component-lines.js";
import {instructionLines} from "../../playback/instruction-lines.js";
import {authoredDeviationGeometry} from "../../analysis/components/black-deviation-regions.js";

// Walk past opponent moves and waits. A terminal branch is a possible handoff.
function* followingQueenEdges(line, edge) {
  const queue=[edge.next],seen=new Set();
  while(queue.length){
    const name=queue.shift();
    if(seen.has(name))continue;
    seen.add(name);
    const following=line.nodes[name]?.edges??[];
    if(!following.length)yield null;
    for(const next of following){
      if(next.actor==="stateQueen")yield next;
      else queue.push(next.next);
    }
  }
}

function instructionSuccessors() {
  const instructionProjection=new Map();
  // Project the existing instruction graphs onto their component-local
  // coordinates. Disjoint descriptor offsets identify ownership only: no
  // hypothetical joined board, register move or chess pass is constructed.
  const templates=Object.entries(authoredDeviationGeometry).map(([source,{size}])=>({source,width:size[0],height:size[1],pieces:[]}));
  const specs=[["increment","inc",null],["jump if zero & decrement","jzdec","state_blocks/jz.txt"],
    ["readblack","black_input","state_blocks/black_input_gate.txt"],["halt","halt",null]],states=[],parts=[],components=[];
  for(const [state,[kind,stem,core]]of specs.entries()){
    states.push([state,0,0,0,0,0,[kind,0,[0,0]]]);
    for(const source of [`state_caps/${stem}_state_top.txt`,`misc/${stem}_state_middle.txt`,`state_caps/${stem}_state_bottom.txt`,
      ...(core?[core]:[]),...(kind!=="halt"?["state_blocks/gate_bottom_to_top.txt"]:[])]){
      const index=templates.findIndex(t=>t.source===source);if(index<0)continue;
      const part={source,index,x:0,y:-1000*parts.length,state};parts.push(part);components.push([index,part.x,part.y,[state]]);
    }
  }
  for(const instance of instructionLines({states,overview:{components}},templates)){
    const local=parts.filter(p=>p.state===instance.state[0]);
    const owner=p=>p&&local.find(part=>p[0]>=part.x&&p[0]<part.x+templates[part.index].width&&p[1]>=part.y&&p[1]<part.y+templates[part.index].height);
    for(const node of Object.values(instance.line.nodes))for(const edge of node.edges??[]){
      if(edge.actor!=="stateQueen"||typeof edge.to!=="string")continue;
      const world=instance.square(edge.to),part=owner(world);if(!part)continue;
      const from=[world[0]-part.x,world[1]-part.y],entries=instructionProjection.get(part.source)??[];
      instructionProjection.set(part.source,entries);
      for(const next of followingQueenEdges(instance.line,edge)){
        if(!next){entries.push({from,nextComponent:null,line:instance.line.id});continue;}
        if(typeof next.to!=="string")continue;
        const destination=instance.square(next.to),nextPart=owner(destination);if(!nextPart)continue;
        entries.push({from,to:[destination[0]-nextPart.x,destination[1]-nextPart.y],nextComponent:nextPart.source,line:instance.line.id});
      }
    }
  }
  return instructionProjection;
}

// Only the authored graph is static. Captures, blockages and reachable exit
// ports must be determined on the live board, also in the published worker.
export function projectReleaseLines() {
  const projected=new Map();
  function routes(source){
    if(!projected.has(source))projected.set(source,{moves:[],exits:[]});
    return projected.get(source);
  }
  const instructions=instructionSuccessors();
  for(const [source,entries] of instructions)for(const {from,nextComponent,line} of entries)
    if(nextComponent!==source)routes(source).exits.push({from,nextComponent,line});
  for(const {source,line,offset} of componentLineBindings){
    const {moves,exits}=routes(source);
    const at=name=>line.squares[name]?.map((n,i)=>n+offset[i]);
    // START has no preceding state-queen edge.
    const start=at(line.initialQueenSquare);
    if(start)for(const edge of line.nodes[line.start]?.edges??[]){
      if(edge.actor!=="stateQueen")continue;
      const to=at(edge.to);
      if(to)moves.push({from:start,to});
    }
    for(const node of Object.values(line.nodes))for(const edge of node.edges??[]){
      if(edge.actor!=="stateQueen")continue;
      const from=at(edge.to);if(!from)continue;
      for(const next of followingQueenEdges(line,edge)){
        if(!next){exits.push({from,nextComponent:null,line:line.id});continue;}
        const to=at(next.to);
        if(to)moves.push({from,to,...(next.branch?{branch:next.branch,label:next.text,line:line.id}:{})});
      }
    }
  }
  // An instruction successor supersedes a component choice at the same stop.
  for(const [source,entries] of instructions)for(const {from,to,nextComponent} of entries)
    if(nextComponent===source)routes(source).moves.push({from,to});
  return projected;
}

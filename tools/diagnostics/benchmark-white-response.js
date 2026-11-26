import {existsSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {performance} from "node:perf_hooks";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";

// An optional checkout directory allows the same fixtures and timer to run
// against a previous selector. Start a new Node process for each checkout.
const checkout = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + "/") : new URL("../../", import.meta.url);
const organized = existsSync(new URL("src/construction/index.js", checkout));
const runtime = new URL(organized ? "src/" : "dist/", checkout);
const load = (directory, name) => import(new URL(organized ? directory + "/" + name : name, runtime));
const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
const {chooseWhiteQueenReleaseResponse}=await load("strategy/release","white-queen-release-response.js");
const {WhiteStrategy}=await load("strategy/white","white-strategy.js");
const {createGateDemo}=await load("playback","component-demo.js");
const summarize=times=>{
  const sorted=times.slice(1).sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
  return {firstMs:Math.round(times[0]),subsequentMedianMs:Number(((sorted[mid]+sorted[sorted.length-1-mid])/2).toFixed(3))};
};

const entrance=templates.find(t=>t.source==="transitions/transition_entrance_l.txt");
const blocked={source:"test/closed-wall.txt",width:9,height:9,pieces:[[4,3,"pawnsB"],[4,2,"pawnsW"]]};
for(const [name,template,stateQueen] of [["Entrance",entrance,[22,11]],["No route",blocked,[4,4]]]){
  const board=new Map(template.pieces.map(([x,y,piece])=>[[x,y].join(),piece]));
  board.set(stateQueen.join(),"queensW");
  const times=[];
  let result;
  for(let i=0;i<9;i++){
    const start=performance.now();
    result=chooseWhiteQueenReleaseResponse(board,{template,stateQueen,history:[],mainLineMove:null});
    times.push(performance.now()-start);
  }
  console.log(JSON.stringify({name,...summarize(times),destination:result.reply.to??null,retries:result.attempts.length}));
}

const {store,game,playback}=await createGateDemo(templates);
await playback.next();game.dynamic.set("1000,1000","knightsB");
const strategy=new WhiteStrategy(store),times=[],line=[];
let knight=[1000,1000];
for(let i=0;i<12;i++){
  const to=knight[0]===1000?[1002,1001]:[1000,1000];
  await game.move(knight,to);knight=to;
  const start=performance.now(),reply=await strategy.propose(game,{playback});
  times.push(performance.now()-start);
  if(!reply.ok)throw new Error(reply.reason);
  line.push([reply.from,reply.to]);await strategy.play(game,reply);
  if(reply.endpoint)break;
}
console.log(JSON.stringify({name:"Assembled INC gate",...summarize(times),line}));

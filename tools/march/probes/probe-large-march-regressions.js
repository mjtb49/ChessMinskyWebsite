// Replay distinct adverse opening choices with fresh attack selection on
// every subsequent turn. No saved board, recorded reply or audit file is
// used to produce moves. Long junction games share an opening prefix.
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const runner=fileURLToPath(new URL("./probe-large-march.js",import.meta.url));
const scenarios={
  universal:[
    // A gate defends a state queen's landing after another wall activates.
    [[120,6000,1],["3907/local/local/99","16833/register/local/91"]],
    // Interceptions, distant escorts and alternating lock heights.
    [[100,7000,2],["1789/local/clock/380","3151/station/clock/24","4551/register/clock/135",
      "6445/station/intercept/111","7329/quiet/intercept/193","7391/register/clock/388"]],
    // Both halves of turns and mergers, with and without a second attack.
    [[62,7200,1],[
      ...[689,789,791,1689,1791].flatMap(p=>[p+"/local/local/1",p+"/local/local/5"]),
      ...[789,791,1791].flatMap(p=>[p+"/local/wait/0",p+"/local/wait/4"]),
    ]],
    [[180,8600,5,31,17],["29523/station/sustain/200","33785/quiet/trap/144"]],
    // A compulsory register capture splits the escort before lock contact.
    [[50,8600,1,13,3,6],["7341/station/lock/230","8685/register/lock/4",
      "13937/register/lock/478","16143/local/lock/98"]],
    // The first crossing connects two bishop-defended entrances.
    [[96,10500,3,19,9,8],["18889/station/escort/136"]],
    // A recapturing guardian needs to clear the queen's entire clock passage.
    [[160,10000,4,25,11,7],["69003/local/sustain/467"]],
    // A turn back toward the opposite face frees a boxed queen instead.
    [[1,12200,4,25,11,0,"--attack=69006,77352,58,77351,59","--attack=69008,77351,59,77350,58"],
      ["69003/local/wait/467"]],
    // Reach the far end of a diagonal passage with a closed local gate.
    [[120,1000,2,47,16,8],["137989/register/clock/108"]],
    // A timed local attack must wait for the prescribed squares to open.
    [[128,6000,2,23,5,8,"--attack=1830,72396,104,72394,102","--attack=1832,72397,105,72397,104",
      "--attack=1838,72394,102,72398,106"],["1789/local/local/380"]],
    [[128,1000,2,47,16,8,"--attack=8626,395,163,394,163","--attack=8628,394,163,396,163",
      "--attack=8646,396,163,395,163"],["8589/station/local/0"]],
  ],
  "game-simulator":[
    [[72,6000,1],["1539/register/reserve/139"]],
    [[100,7000,2],["1619/station/clock/403","1905/register/clock/414","1937/station/clock/124",
      "3133/register/clock/46","3859/station/clock/417","4665/register/clock/158",
      "5441/station/clock/346","5657/quiet/clock/154","6245/local/clock/438","6935/register/intercept/34"]],
    // Include the corner interception that used to exhaust the route search.
    [[140,8000,3],["659/station/sustain/6","1945/register/late-trap/413","2209/register/sustain/189",
      "3103/register/sustain/62","6587/register/sustain/80","8171/register/sustain/139"]],
    [[180,8600,5,31,17],["19023/local/trap/82"]],
    [[50,8600,1,13,3,6],["23635/station/lock/116","25937/station/lock/512"]],
    // Taking the turn's own exit instead would add over 2,000 lock moves.
    [[96,600,1,23,5],["15991/station/wait/28"]],
    // At the BLACK input prompt a second register contests the clearance.
    [[80,9000,1,17,3,2],["239337/local/pocket/3"]],
    // A remote register takes the pawn below the rook. A second takes
    // the recapturer and the third draws the queen out on a lower ray.
    [[1,1000,1,100000000000033,5,0,"--attack=239344,4000000000508598,-4000000000365378,143376,-156",
      "--attack=239346,-175,-364054,507274,-364054","--attack=239348,507274,-364054,143376,-156",
      "--attack=239350,-6376,-370175,513395,-370175"],["239341/station/wait/0"]],
    // Two register captures leave the next roof breach 72,324 files away.
    [[120,1000,2,47,16,8],["127251/station/clock/97"]],
  ],
};

const selected=process.argv.slice(2);
for(const id of selected.length?selected:Object.keys(scenarios)){
  if(!Object.hasOwn(scenarios,id))throw Error("Expected universal or game-simulator");
  for(const [parameters,cases] of scenarios[id]){
    const result=spawnSync(process.execPath,[runner,id,cases.join(","),...parameters.map(String)],{stdio:"inherit"});
    if(result.error)throw result.error;
    if(result.status!==0)process.exitCode=1;
  }
}

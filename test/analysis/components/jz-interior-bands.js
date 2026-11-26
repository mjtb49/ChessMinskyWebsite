import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {deviationRegions,interiorAreaAt,serializeDeviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";
import {authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {compileReleaseInvariants,releaseInvariantActorLocations} from "../../../src/analysis/components/release-invariants.js";
import {whiteQueenReleaseArrangements} from "../../../src/analysis/search/white-queen-release-audit.js";
import {localAuditArrangements} from "../../../src/analysis/search/black-deviation-audit.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const template=templates.find(item=>item.source==="state_blocks/jz.txt");
const boardOf=()=>new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const squares=area=>area.runs.flatMap(([y,x1,x2])=>Array.from({length:x2-x1+1},(_,index)=>`${x1+index},${y}`));
const hash=points=>createHash("sha256").update(JSON.stringify([...points].sort())).digest("hex");
const bandId=x=>x<=36?"interior-7":x>=66?"interior-8":"interior-5";

test("JZ's three x-bands preserve every square of former Interior 5 and every other gate",()=>{
  const regions=deviationRegions(template),areas=regions.interiorAreas;
  assert.equal(areas.length,8);
  const bands=areas.filter(area=>area.parentInteriorId==="interior-5"),points=bands.flatMap(squares);
  assert.equal(new Set(points).size,425);assert.equal(points.length,425);
  assert.equal(hash(points),"bd8243f2d14cf6d8b6a4d00aca9ec891acb2fd91010ca0d5888b43b32b856cba","Exact original Interior 5 square inventory");
  assert.deepEqual(Object.fromEntries(bands.map(area=>[area.id,squares(area).length])),{"interior-5":300,"interior-7":64,"interior-8":61});
  for(const area of bands)for(const at of squares(area))assert.equal(area.id,bandId(Number(at.split(",")[0])));
  for(const x of [36,37,65,66])assert.ok(points.some(at=>Number(at.split(",")[0])===x),`The boundary file x=${x} remains covered`);
  const unchanged={
    "interior-1":"aa6fb36d0659e163500c971d238a25661a3bc90981c4669fe23178fa53b7f3cc",
    "interior-2":"7169099f1b198de1a2507023ad8a2f2242aadd549c60b5b996952087d09180ee",
    "interior-3":"158b697d77bb9d1572bb27611455d273c636cea1be3169b2694862993a160522",
    "interior-4":"a5fa16dba986db0dc8b24213e2404394b1a05355adca230194b76c03fb270fb1",
    "interior-6":"62d9370f1e92d0d5d242b1baae66cf80c589c9a1a4edec6262f1f43c72352338",
  };
  for(const [id,expected]of Object.entries(unchanged))assert.equal(hash(squares(areas.find(area=>area.id===id))),expected,id);
  const serialized=JSON.parse(JSON.stringify(serializeDeviationRegions(regions)));
  for(const at of regions.interior)assert.equal(interiorAreaAt(serialized,at.split(",").map(Number)),interiorAreaAt(regions,at.split(",").map(Number)));
});

test("both dual bishops belong only to central Interior 5, with no invented flank bishops",()=>{
  const regions=deviationRegions(template),areas=regions.interiorAreas,center=areas.find(area=>area.id==="interior-5");
  assert.equal(center.gateBishopGroups.length,2);
  for(const bishop of [[40,55],[62,55]])assert.equal(interiorAreaAt(regions,bishop),center.id);
  for(const id of ["interior-7","interior-8"])assert.deepEqual(areas.find(area=>area.id===id).gateBishopGroups,[]);
  const recorded=areas.flatMap(area=>area.gateBishopGroups.flat().map(point=>point.join())),expected=authoredGateBishopGroups(template.source).flat().map(point=>point.join());
  assert.equal(new Set(recorded).size,recorded.length);assert.deepEqual(recorded.sort(),expected.sort());
});

test("wall actors preserve their previous parent gate before the authored x-band assignment",()=>{
  const regions=deviationRegions(template),board=boardOf(),bands=regions.interiorAreas.filter(area=>area.parentInteriorId==="interior-5");
  // Collapse only the subdivision to recover the original seed ordering and
  // nearest-parent assignment; each one-cell run is in the original row order.
  const parentRuns=bands.flatMap(squares).map(at=>at.split(",").map(Number)).sort((a,b)=>a[1]-b[1]||a[0]-b[0]).map(([x,y])=>[y,x,x]);
  const collapsed={...regions,interiorAreas:regions.interiorAreas.filter(area=>!["interior-7","interior-8"].includes(area.id)).map(area=>{
    if(area.id!=="interior-5")return area;
    const {parentInteriorId,xBand,...parent}=area;return {...parent,runs:parentRuns};
  })};
  const before=compileBlackComponentConfinement(template,{board,regions:collapsed}),after=compileBlackComponentConfinement(template,{board,regions});
  let changed=0,wallChanged=0;
  for(const actor of after.boundary.actors){
    const old=before.interiors.actorAreas.get(actor.id),current=after.interiors.actorAreas.get(actor.id);
    const expected=old.endsWith("/interior-5")?`${template.source}@0,0/${bandId(actor.origin[0])}`:old;
    assert.equal(current,expected,`${actor.piece} originally at ${actor.origin}`);
    if(current!==old){changed++;if(!regions.interior.has(actor.origin.join()))wallChanged++;}
  }
  assert.equal(changed,71);assert.ok(wallChanged>0,"Off-mask Black wall actors must receive fixed band ownership too");
  assert.deepEqual(checkBlackComponentConfinement(board,{baseline:after}).violations,[]);
});

test("all authored JZ standard and release setups satisfy the full cross-band condition",()=>{
  const regions=deviationRegions(template),original=boardOf();
  const invariant=compileReleaseInvariants(template,{initialBoard:original,gateBishopGroups:authoredGateBishopGroups(template.source)});
  const releases=whiteQueenReleaseArrangements(templates).get(template.source),arrangements=[...localAuditArrangements(templates).arrangements.get(template.source),...releases];
  assert.equal(releases.length,58);
  assert.equal(releases.filter(phase=>phase.id.includes("critical-both-absent")).length,29);
  for(const arrangement of arrangements){
    const board=new Map(original);for(const [at,piece]of arrangement.setup??[])if(piece)board.set(at,piece);else board.delete(at);
    const baseline=compileBlackComponentConfinement(template,{board,regions,originalActors:invariant.actors,
      actorLocations:releaseInvariantActorLocations(board,{baseline:invariant})});
    assert.ok([...baseline.interiors.actorAreas.values()].every(Boolean),arrangement.id);
    assert.deepEqual(checkBlackComponentConfinement(board,{baseline,blackToMove:true,allowPendingPawnCapture:false}).violations,[],arrangement.id);
  }
});

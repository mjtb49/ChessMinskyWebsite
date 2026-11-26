import {mainLineDefenseRules,bishopThreatRules,registerDefenseTriggers,leakSquares} from "../../strategy/black/main-line-defense.js";
import {fiftySources,fiftyDefenses} from "../../strategy/black/machine-strategy.js";
import {geometryFingerprint} from "../../review/components/capture-review.js";

export const PAIRING_AUDIT_FORMAT="minsky-pairing-audit/v1";
export const PAIRING_AUDIT_STORAGE="minsky-pairing-audit.v1";
const local=(point,origin)=>point?.map((v,i)=>v-origin[i])??null;
const world=(point,origin)=>point.map((v,i)=>v+origin[i]);
const inside=(p,t,o)=>p && p[0]>=o[0] && p[1]>=o[1] && p[0]<o[0]+t.width && p[1]<o[1]+t.height;

// Audit the same instantiated rules that the live dispatcher uses. This does
// not replay or advance the main line, scan repeated pipes, or simulate moves.
// Records use source-local coordinates so translated copies share sign-offs.
export async function buildPairingAudit(game,playback,{isCurrent=()=>true}={}) {
  const records=[],hashes=new Map(),store=game.store;
  const add=async({template,origin,state,key,target=null,cue=null,start=null,to=null,triggers,response,branch=null,extra={}})=>{
    if(!isCurrent())return;
    if(!hashes.has(template))hashes.set(template,await geometryFingerprint(template));
    const rule={source:template.source,branch,target:local(target,origin),cue:local(cue,origin),
      start:local(start,origin),to:local(to,origin),triggers:triggers.map(t=>({...t,...(t.point?{point:local(t.point,origin)}:{})})),response,...extra};
    const fingerprint=await geometryFingerprint({version:1,geometry:hashes.get(template),rule});
    records.push({key:JSON.stringify([template.source,...key]),fingerprint,geometry:hashes.get(template),rule,
      origin,state,template,target,cue,start,to});
  };
  for(const rule of mainLineDefenseRules(playback)) {
    if(!isCurrent())return [];
    const point=rule.to??rule.cue;
    const parts=await store.componentsFor({minX:point[0],maxX:point[0],minY:point[1],maxY:point[1]});
    const owners=parts.filter(p=>inside(point,store.templates[p[1]],p.slice(2,4)));
    // Prefer the rule's own finite parent when its boundary overlaps a pipe.
    const owner=owners.find(p=>store.templates[p[1]].source===rule.instance.binding?.source)??owners[0];
    if(!owner)continue;
    const template=store.templates[owner[1]],origin=owner.slice(2,4),state=rule.instance.state?.[0]??null;
    const key=[rule.instance.line.id,rule.edge.id??rule.edge.actor,rule.instance.line.branch??null];
    if(rule.actor.piece==="bishopsB") {
      const targets=template.pieces.filter(p=>p[2]==="pawnsB").map(p=>world(p.slice(0,2),origin));
      const pairs=await bishopThreatRules(game,[rule],null,targets,{identify:true});
      if(!pairs.length)await add({template,origin,state,key:[...key,"unbound"],cue:rule.cue,start:rule.start,to:rule.to,
        triggers:[{kind:"unbound"}],response:"No critical pawn inferred for this authored bishop edge. Audit whether this is restoration/locking only or a missing pairing.",branch:rule.instance.line.branch});
      for(const [i,pair] of pairs.entries())await add({template,origin,state,key:[...key,i],target:pair.target,cue:rule.cue,start:rule.start,to:rule.to,
        triggers:[{kind:"attack-pawn",point:pair.target}],response:"Keep the tracked bishop at this endpoint, or move it here legally, preserving all other critical defenses.",branch:rule.instance.line.branch});
    } else {
      const relevantLeaks=leakSquares(store).filter(e=>e.part[3]?.includes(state)).map(e=>({source:e.source,point:local(e.point,origin)}));
      await add({template,origin,state,key,target:rule.instance.defenseTargets?.registerPawn,cue:rule.cue,to:rule.to,
        triggers:registerDefenseTriggers(rule),branch:rule.instance.line.branch,
        response:rule.edge.to?.input?"Request Black's input; do not invent a register value.":`Move tracked R${rule.instance.line.registerIndex+1} to ${rule.edge.to?.ray??rule.edge.to}. If already guarding, no move is required.`,
        extra:{register:rule.instance.line.registerIndex,destination:rule.edge.to,relevantLeaks}});
    }
  }
  for(const part of store.manifest.overview?.components??[]) {
    const template=store.templates[part[0]];if(!fiftySources.has(template.source) || store.manifest.fiftyMoveRule===false)continue;
    const origin=part.slice(1,3);
    for(const [i,r] of fiftyDefenses.entries()) {
      const start=[r.to,r.other].find(at=>template.pieces.some(p=>p[0]===at[0] && p[1]===at[1] && p[2]==="bishopsB"));
      await add({template,origin,state:part[3]?.[0]??null,key:["clock-defense",i],target:world(r.pawn,origin),start:start?world(start,origin):null,to:world(r.to,origin),
        triggers:[{kind:"attack-pawn",point:world(r.pawn,origin)}],response:"Keep the named clock-gate bishop on this endpoint; otherwise move it from its other endpoint. Other pawn changes do not revoke this pairing.",extra:{other:r.other}});
    }
  }
  return records;
}

export function triggerDescription(trigger) {
  const p=trigger.point?`(${trigger.point})`:"";
  return ({"queen-on":`White's state queen occupies ${p}.`,
    "attack-pawn":`The state queen attacks the critical Black pawn at ${p}, including a discovered attack after a pawn move.`,
    "reach-empty":`The state queen can legally reach the empty preparatory/fork square ${p} in one move.`,
    "attack-input-queen":`The register queen is on X ${p} and White's state queen attacks her.`,
    "reachable-leak":`White can reach a same-state leak on the prescribed ${trigger.ray} guarding diagonal.`,
    unbound:"No direct critical-pawn pairing was inferred for this edge."})[trigger.kind]??"Unknown trigger: requires review.";
}

// Translated copies share a sign-off, so navigation must not revisit the same
// mathematical rule just because another state contains it.
export function nextUnapprovedPairing(records,index,decisions) {
  const seen=new Set([records[index]?.fingerprint]);
  for(let step=1;step<records.length;step++) {
    const i=(index+step)%records.length,r=records[i];
    if(seen.has(r.fingerprint))continue;
    seen.add(r.fingerprint);
    if(decisions.status(r)!=="approved")return i;
  }
  return -1;
}

// These are human audit decisions, deliberately not executable edits or an
// automatic migration of capture approvals. Keep old fingerprints to expose
// changes after a coauthor replaces a component or changes a trigger.
export class PairingAuditDecisions {
  constructor(storage=null) {
    this.storage=storage;this.entries=new Map();this.drafts=new Map();this.warning="";
    try {const raw=storage?.getItem(PAIRING_AUDIT_STORAGE);if(raw)this.import(raw,false);}
    catch(error){this.warning=`Could not load pairing audit: ${error.message}`;}
  }
  status(record) {
    return this.entries.get(record.fingerprint)?.status??([...this.entries.values()].some(e=>e.key===record.key)?"changed":"pending");
  }
  note(record){return this.drafts.get(record.fingerprint)??this.entries.get(record.fingerprint)?.notes??"";}
  saveNotes(record,notes) {
    if(typeof notes!=="string" || notes.length>10000)throw new Error("Invalid audit notes.");
    // Notes alone must not approve a changed rule or erase its changed status.
    if(notes===(this.entries.get(record.fingerprint)?.notes??""))this.drafts.delete(record.fingerprint);
    else this.drafts.set(record.fingerprint,notes);
    this.persist();
  }
  decide(record,status,notes="") {
    if(!["approved","needs-correction","pending"].includes(status) || typeof notes!=="string" || notes.length>10000)throw new Error("Invalid audit decision.");
    this.entries.set(record.fingerprint,{key:record.key,fingerprint:record.fingerprint,geometry:record.geometry,
      rule:structuredClone(record.rule),status,notes});this.drafts.delete(record.fingerprint);this.persist();
  }
  export(){return JSON.stringify({format:PAIRING_AUDIT_FORMAT,entries:[...this.entries.values()],drafts:[...this.drafts].map(([fingerprint,notes])=>({fingerprint,notes}))},null,2);}
  import(raw,persist=true) {
    if(raw.length>20_000_000)throw new Error("Pairing audit file is too large.");
    const data=JSON.parse(raw);
    if(!data || data.format!==PAIRING_AUDIT_FORMAT || !Array.isArray(data.entries) || data.entries.length>20000)throw new Error("Not a pairing-audit export.");
    const additions=new Map();
    for(const e of data.entries) {
      if(!e || typeof e.key!=="string" || e.key.length>2000 || !/^[a-f0-9]{64}$/.test(e.fingerprint)
        || !/^[a-f0-9]{64}$/.test(e.geometry) || !["approved","needs-correction","pending"].includes(e.status)
        || typeof e.notes!=="string" || e.notes.length>10000 || !e.rule || typeof e.rule.source!=="string"
        || additions.has(e.fingerprint))throw new Error("Invalid pairing-audit entry.");
      additions.set(e.fingerprint,structuredClone(e));
    }
    const drafts=new Map();
    if(data.drafts!==undefined) {
      if(!Array.isArray(data.drafts) || data.drafts.length>20000)throw new Error("Invalid audit drafts.");
      for(const d of data.drafts) {
        if(!d || !/^[a-f0-9]{64}$/.test(d.fingerprint) || typeof d.notes!=="string" || d.notes.length>10000 || drafts.has(d.fingerprint))throw new Error("Invalid audit draft.");
        drafts.set(d.fingerprint,d.notes);
      }
    }
    // Validate the whole file before modifying existing decisions or drafts.
    for(const [key,value] of additions)this.entries.set(key,value);
    for(const [key,value] of drafts)this.drafts.set(key,value);
    if(persist)this.persist();
  }
  persist() {
    try {this.storage?.setItem(PAIRING_AUDIT_STORAGE,this.export());this.warning=this.storage?"":"Browser storage unavailable; export to retain these decisions.";}
    catch {this.warning="Browser storage failed; export to retain these decisions.";}
  }
}

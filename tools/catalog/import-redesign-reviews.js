import {readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {MachineStrategy} from "../../src/strategy/black/machine-strategy.js";
import {CaptureReview,parseReviewBundle} from "../../src/review/components/capture-review.js";
import {reviewInventory} from "../../src/review/components/review-navigation.js";
import {reviewFingerprint} from "../../src/review/components/review-configurations.js";

// Import a completed human-authored export verbatim, retaining its archives.
// The historical pre-redesign bundle remains untouched for regression tests.
const input=process.argv[2];
if(!input)throw new Error("Usage: node tools/catalog/import-redesign-reviews.js <export.json>");
const raw=await readFile(input,"utf8"),reviews=parseReviewBundle(raw);
const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8"));
const strategy=new MachineStrategy({templates},raw);
const report=await reviewInventory(strategy.entries,id=>strategy.catalogue(strategy.entries.find(e=>e.id===id)),
  async cat=>strategy.reviews.get(await reviewFingerprint(cat))??new CaptureReview(await reviewFingerprint(cat)));
if(report.pending || report.blocked.length)throw new Error(`Incomplete/current-geometry mismatch: ${report.approved}/${report.total} approved; ${report.blocked.length} blocked. Nothing imported.`);
await writeFile(new URL("../../src/data/reviews/component-redesign-reviews.json",import.meta.url),raw);
console.log(`Imported ${reviews.length} records; ${report.approved}/${report.total} current arrangements approved. SHA256 ${createHash("sha256").update(raw).digest("hex")}`);

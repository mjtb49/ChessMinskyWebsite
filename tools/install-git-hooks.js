import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
const git=args=>execFileSync("git",args,{encoding:"utf8"}).trim();
const root=git(["rev-parse","--show-toplevel"]);
let previous="";try{previous=git(["config","--get","core.hooksPath"]);}catch(error){if(error.status!==1)throw error;}
if(previous&&previous!==".githooks")throw new Error(`Existing core.hooksPath is ${previous}; integrate the repository size hook there rather than replacing it automatically.`);
fs.chmodSync(path.join(root,".githooks/pre-commit"),0o755);
git(["config","--local","core.hooksPath",".githooks"]);
console.log("Installed .githooks/pre-commit for this checkout. It validates staged blob sizes before each commit.");

import {hasLocalAuditAttackerModel} from "../../src/analysis/components/black-component-criteria.js";

// Budgets are reusable preferences, not reusable evidence. Former-model deeper
// overrides are deliberately not a backlog for the new local-only search.
export function savedLocalAuditOptions(report,{release=false}={}){
  if(hasLocalAuditAttackerModel(report?.attackerModel))return {...report.options};
  const options={...report?.options,maxQueens:0};
  if(release){
    const phases=Object.fromEntries(Object.entries(options.phaseOptions??{}).filter(([source])=>/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(source)));
    if(Object.keys(phases).length)options.phaseOptions=phases;else delete options.phaseOptions;
  }
  return options;
}

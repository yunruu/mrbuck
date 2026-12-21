export type Batch = {ms:number,valid:boolean,correct:number}
type Observation = {device:string,os:string,browser:string,mode:string,variant:string,
  backend:string,build:string,runId:string,simulated:boolean,physical:boolean,offline:boolean,verified:boolean,thermalWarnings:number|null,crashes:number|null,results:Batch[]}
export function eligible(o:Observation) {
  return o.simulated===false && o.mode==='installed' &&
    [o.device,o.os,o.browser,o.build,o.runId].every(s=>typeof s==='string'&&s.trim().length>0) &&
    ['q4f16','q8'].includes(o.variant) && ['wasm','webgpu'].includes(o.backend) &&
    o.physical===true && o.offline===true && o.verified===true &&
    o.thermalWarnings===0 && o.crashes===0 && o.results.length===5 &&
    Array.from(o.results).every(b=>b?.valid===true && Number.isFinite(b.ms) && b.ms>0 &&
      Number.isInteger(b.correct) && b.correct>=0 && b.correct<=20)
}

import { rank } from './scoring.mts'

export type Sample = {results:Batch[],coldMs:number,median:number,p95:number}
export type Run = {variant:string,backend:string,sample:Sample,installed:number,transfer?:number}
export function compare(runs:Run[]) {
  if(new Set(runs.map(r=>r.variant)).size<2) return 'Run both variants to compare.'
  const entries = runs.map(r=>({
    ...r,eligible:r.sample.results.length===5 && r.sample.results.every(b=>b.valid),
    correct:r.sample.results.reduce((n,b)=>n+b.correct,0)
  }))
  const best = rank(entries)
  const table = entries.map(e=>e.variant+' '+e.backend+' '+e.correct+'/100, '+
    e.installed+' payload bytes, '+(e.transfer??'unknown')+' received'+(e.eligible?'':' (invalid output)'))
  return table.join(' · ')+' · '+(best?'Provisional leader '+best.variant+' '+best.backend:
    'No clear leader. Check invalid results, missing measurements or ties.')+
    ' Physical eligibility requires separate review.'
}

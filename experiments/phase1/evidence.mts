export type Batch = {ms:number,valid:boolean,correct:number}
type Observation = {physical:boolean,offline:boolean,verified:boolean,thermalWarnings:number|null,crashes:number|null,results:Batch[]}
export function eligible(o:Observation) {
  return o.physical===true && o.offline===true && o.verified===true &&
    o.thermalWarnings===0 && o.crashes===0 && o.results.length===5 &&
    o.results.every(b=>b.valid===true && Number.isFinite(b.ms) && b.ms>0 &&
      Number.isInteger(b.correct) && b.correct>=0 && b.correct<=20)
}

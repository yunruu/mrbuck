import { facts, rows, labels } from './fixtures.mjs'

export function score(text:string) {
  const invalid = {valid:false,correct:0,error:'invalid schema'}
  if(text.length>2048) return invalid
  try {
    const obj = JSON.parse(text)
    if(Object.keys(obj).sort().join()!=='labels,reason,remaining' ||
        !Array.isArray(obj.labels) || obj.labels.length!==rows.length ||
        !obj.labels.every((label:string)=>labels.includes(label))) return invalid
    const correct = rows.filter(r=>obj.labels[r.id]===r.expected).length
    const valid = obj.remaining===facts.remaining && obj.reason==='budget minus spent'
    return {correct,valid,error:valid?'':'unsupported explanation'}
  } catch { return invalid }
}

type Result = {eligible:boolean,correct:number,installed?:number,transfer?:number}
export function rank<T extends Result>(runs:T[]) {
  let best = runs.filter(r=>r.eligible)
  for(const key of ['correct','installed','transfer'] as const) {
    if (best.length<2) break
    if(best.some(r=>!Number.isFinite(r[key]))) return
    const value = (key==='correct'?Math.max:Math.min)(...best.map(r=>r[key]!))
    best = best.filter(r=>r[key]===value)
  }
  if(best.length===1) return best[0]
}
export function stats(times:number[]) {
  const sorted = times.slice().sort((a,b)=>a-b)
  return {median:sorted[Math.floor(times.length/2)],p95:sorted[Math.ceil(times.length*.95)-1]}
}

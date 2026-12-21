import { facts, rows, labels } from './fixtures.mjs'

export function score(text:string) {
  const invalid = {valid:false,correct:0,error:'invalid schema'}
  if(text.length>2048) return invalid
  try {
    const clean = text.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,"$1")
    const obj = JSON.parse(clean)
    if (!obj?.labels || Array.isArray(obj.labels) || typeof obj.labels!=='object')
      return {...invalid,error:'missing ID map'}
    if (Object.keys(obj.labels).length!==rows.length) return {...invalid,error:'wrong ID count'}
    if (Object.keys(obj).sort().join()!=='labels,reason,remaining')return {...invalid,error:'unexpected fields'}
    if (!rows.every(r=>labels.includes(obj.labels[r.id+1])))return {...invalid,error:'unknown ID or label'}
    const correct = rows.filter(r=>obj.labels[r.id+1]===r.expected).length
    const valid = obj.remaining===facts.remaining && obj.reason==='budget minus spent'
    return {correct,valid,error:valid?'':'unsupported explanation'}
  } catch { return {...invalid,error:"malformed JSON ("+text.length+" chars)"} }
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

import { expect, test } from 'vitest'
import { append, inspect, operationId, union, type Operation } from '../src/domain/replication.ts'

const a = 'a'.repeat(64), b = 'b'.repeat(64)
const base = append([],a,{changes:[{type:'category',id:'c',name:'Base'}]})
const left = append(base,a,{changes:[{type:'removeCategory',id:'c'}]})
const right = append(base,b,{changes:[{type:'category',id:'c',name:'Tea'}]})

test('100 interrupted, reordered, duplicated exchanges preserve independent edits and explicit decisions',()=>{
  let seed=73
  const shuffle=(log:Operation[])=>{
    const out=log.slice()
    for(let i=out.length-1;i>0;i--){
      seed=(seed*16807)%2147483647
      const j=seed%(i+1)
      ;[out[i],out[j]]=[out[j]!,out[i]!]
    }
    return out
  }
  for(let i=0;i<100;i++){
    const l=append(left,a,{changes:[{type:'account',id:'bank'+i,mode:'manual'}]})
    const r=append(right,b,{changes:[{type:'account',id:'card'+i,mode:'statement'}]})
    const interrupted=shuffle(r).slice(0,i%r.length)
    const merged=union(l,[...interrupted,...shuffle(r),...r])
    const other=union(r,shuffle(l))
    const conflicts=inspect(merged).conflicts
    expect(conflicts).toEqual(inspect(other).conflicts)
    expect(conflicts).toHaveLength(1)
    const reject=operationId((i%2?left:right)[1]!)
    const decision=append(merged,a,{reject:[reject]})
    const after=inspect(union(other,shuffle(decision)))
    expect(after).toEqual(inspect(decision))
    expect(after.conflicts).toEqual([])
    expect(after.changes.filter(c=>c.type==='account')).toHaveLength(2)
    expect(after.changes.some(c=>c.type==='removeCategory')).toBe(!(i%2))
  }
})

test('missing bases, equivocation, invalid decisions and malformed financial edits fail closed',()=>{
  expect(()=>inspect(left.slice(1))).toThrow()
  expect(()=>union(left,append(base,a,{changes:[{type:'category',id:'c',name:'Fork'}]}))).toThrow()
  expect(()=>inspect(append(base,b,{reject:['absent']}))).toThrow()
  expect(()=>inspect(append(base,b,{changes:[{type:'removeCategory',id:'absent'}]}))).toThrow()
})

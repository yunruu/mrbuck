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

test('parallel decisions cannot silently discard both edits or unrelated records',()=>{
  const mixed=union(left,right)
  const pickA=append(mixed,a,{reject:[operationId(right[1]!)]})
  const pickB=append(mixed,b,{reject:[operationId(left[1]!)]})
  const disputed=union(pickA,pickB)
  const [conflict]=inspect(disputed).conflicts
  expect(conflict?.choices).toHaveLength(2)
  const resolved=inspect(append(disputed,a,{reject:[operationId(pickA.at(-1)!)]}))
  expect(resolved.changes).toEqual(inspect(right).changes)
  expect(inspect(union(pickA,append(mixed,b,{reject:[operationId(right[1]!)]}))).conflicts).toEqual([])
  expect(()=>inspect(append(mixed,a,{reject:[operationId(base[0]!)]}))).toThrow()
  const newer=append(right,b,{changes:[{type:'category',id:'c',name:'Coffee'}]})
  const keepLeft=inspect(append(union(newer,left),a,{reject:[operationId(newer.at(-1)!)]}))
  expect(keepLeft.conflicts).toHaveLength(0)
  expect(keepLeft.changes.at(-1)?.type).toBe('removeCategory')
})

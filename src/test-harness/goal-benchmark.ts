import { allocate } from '../domain/planning/goals.ts'

export function benchmark() {
  const goals = Array.from({length:20},(_,i) => ({
    id:'Synthetic '+i, target:200000+i*5000, saved:10000, priority:i, due:'2029-01',
  }))
  const samples:number[] = []
  let checksum = 0
  for (let i=0;i<220;i++) {
    goals[0]!.priority = i%21
    const start = performance.now()
    const result = allocate('2027-01',100000+i,goals)
    const elapsed = performance.now()-start
    checksum += result.rows[0]!.monthly
    if (i>=20) samples.push(elapsed)
  }
  samples.sort((a,b) => a-b)
  return {goals:20,runs:samples.length,p95ms:samples[189]!,maxMs:samples.at(-1),checksum}
}

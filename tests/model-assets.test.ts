import { test, expect } from 'vitest'
import { inventory,selectFiles,verify } from '../src/adapters/intelligence/assets.ts'
import { corpus } from './helpers/advice-corpus.ts'

test('reject malformed inventory before loading model or receiving private input',async()=>{
  expect(()=>selectFiles([])).toThrow()
  const files=inventory.map(p=>({name:p.path.split('/').at(-1)!,size:p.size,
    arrayBuffer:async()=>new ArrayBuffer(0)}) as File)
  expect(()=>selectFiles([...files,files[0]!])).toThrow()
  await expect(verify(files)).rejects.toThrow('Invalid model file')
})

test('300 distinct merchants, disjoint rule and model partitions',()=>{
  const {examples}=corpus()
  expect(new Set(examples.map(e=>e.merchant.toLowerCase())).size).toBe(300)
  expect(examples.filter(e=>e.request)).toHaveLength(240)
  expect(examples.filter(e=>e.rule===e.expected)).toHaveLength(60)
  expect(examples.some(e=>e.rule && e.request)).toBe(false)
})

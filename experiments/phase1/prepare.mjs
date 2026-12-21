import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { validate } from './contracts.mjs'
import pin from './model.json' with { type: 'json' }

export const root = import.meta.dirname
export const local = root + '/.local'
export const hash = data => createHash('sha256').update(data).digest('hex')
export const runtime = {
  '/transformers.js': '@huggingface/transformers/dist/transformers.min.js',
  '/ort-wasm-simd-threaded.asyncify.mjs': 'onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs',
  '/ort-wasm-simd-threaded.asyncify.wasm': 'onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm',
  '/pdf.mjs': 'pdfjs-dist/build/pdf.min.mjs',
  '/pdf.worker.mjs': 'pdfjs-dist/build/pdf.worker.min.mjs'
}
export async function inventory(path, bytes, step = 8 * 1024 ** 2, expected) {
  const sha = hash(bytes)
  if (expected && sha !== expected) throw Error('Digest mismatch for ' + path)
  const parts = []
  for (let offset = 0; offset < bytes.length; offset += step) {
    const chunk = bytes.subarray(offset,offset + step)
    parts.push({offset,size:chunk.length,hash:hash(chunk)})
  }
  return {path,size:bytes.length,hash:sha,parts}
}

async function prepare() {
  mkdirSync(local + '/onnx',{recursive:true})
  const files = []
  for (const f of pin.files) {
    const target = local + '/' + f.path
    const tmp = target + '.download'
    if (!existsSync(target)) {
      const url = 'https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX/resolve/' + pin.revision + '/' + f.path
      execFileSync('curl',['-q','-fsSL','--proto','=https','--retry','2','-o',tmp,url],{stdio:'inherit'})
    }
    const bytes = readFileSync(existsSync(target) ? target : tmp)
    if (bytes.length !== f.size) throw Error('Length mismatch for ' + f.path)
    if (!f.sha256) {
      // Validate non-LFS data against the upstream Git blob identifier.
      const id = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')
      if (id !== f.blobId) throw Error('Unexpected Git object for ' + f.path)
    }
    const asset = await inventory(f.path,bytes,undefined,f.sha256)
    if (!existsSync(target)) renameSync(tmp,target)
    files.push(asset)
    console.log(f.path,asset.size,asset.hash)
  }
  const versions = Object.fromEntries(['@huggingface/transformers','onnxruntime-web','pdfjs-dist'].map(name =>
    [name,JSON.parse(readFileSync(root+'/../../node_modules/'+name+'/package.json')).version]))
  const assets = Object.entries(runtime).map(([url,path]) => {
    const data = readFileSync(root+'/../../node_modules/'+path)
    return {url,size:data.length,hash:hash(data)}
  })
  const manifest = JSON.stringify(validate({revision:pin.revision,base:pin.base,
    licence:'Apache-2.0 upstream, conversion redistribution unverified',versions,assets,
    variants:{q4f16:'onnx/model_q4f16.onnx',q8:'onnx/model_quantized.onnx'},files}))
  writeFileSync(local+'/manifest.json',manifest)
  writeFileSync(local+'/manifest.sha256',hash(manifest))
}
if (import.meta.main) await prepare()

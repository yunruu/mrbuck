/** @typedef {{hash:string,size:number,offset:number}} Part */
/** @typedef {{path:string,hash:string,size:number,parts:Part[]}} Asset */
/** @typedef {{revision:string,files:Asset[]}} Inventory */
/** @param {BufferSource} bytes */
export async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,'0')).join('')
}

/** @param {Inventory} manifest */
export function validate(manifest) {
  const sha = /^[a-f0-9]{64}$/
  const paths = new Set()
  if (!/^[a-f0-9]{40}$/.test(manifest.revision) || !manifest.files.length)
    throw Error('Invalid model inventory')
  for (const file of manifest.files) {
    if (!/^(onnx\/)?[a-z0-9_-]+\.(json|onnx)$/.test(file.path) ||
        paths.has(file.path) || !sha.test(file.hash)) throw Error('Invalid asset')
    paths.add(file.path)
    let end = 0
    for (const part of file.parts) {
      if (!sha.test(part.hash) || part.offset !== end || !Number.isSafeInteger(part.size) ||
          part.size <= 0 || part.size > 8 * 1024 ** 2) throw Error('Invalid part')
      end += part.size
    }
    if (!end || end !== file.size) throw Error('Invalid file size')
  }
  return manifest
}

/** @param {Response} response @param {number} limit */
export async function bounded(response, limit) {
  if (!response.ok || !response.body) throw Error('Asset unavailable')
  const reader = response.body.getReader()
  const bytes = new Uint8Array(limit)
  let offset = 0
  try {
    while (true) {
      const {done,value} = await reader.read()
      if (done) break
      if (value.length > limit-offset) throw Error('Asset exceeds integrity limit')
      bytes.set(value,offset)
      offset+=value.length
    }
    return bytes.subarray(0,offset)
  } finally { await reader.cancel() }
}

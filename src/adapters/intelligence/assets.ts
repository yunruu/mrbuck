import sodium from 'libsodium-wrappers-sumo'

// Local Qwen3-0.6B-ONNX revision 79346d370dfae34801d26993fda9ae2372900fd0.
export const inventory = [
  {
    "path": "config.json",
    "size": 912,
    "hash": "8a04114ba59cc42b47d804d35d1d5c61d746ae4634f41f796768c6e302d39b9e"
  },
  {
    "path": "generation_config.json",
    "size": 219,
    "hash": "9e9e031ae8bca36eefcdcdd0b35d83c61baa01e31d68d5f5a961c9ca1a4b95bf"
  },
  {
    "path": "onnx/model_q4f16.onnx",
    "size": 569789750,
    "hash": "9e33a5911974174761d0dfdcc0bec975d9c45af0eae5e9eb647b8ba9442a8f91"
  },
  {
    "path": "special_tokens_map.json",
    "size": 613,
    "hash": "76862e765266b85aa9459767e33cbaf13970f327a0e88d1c65846c2ddd3a1ecd"
  },
  {
    "path": "tokenizer.json",
    "size": 9117040,
    "hash": "e7a95fce95bf5b0946d0ddb3f9d7caa030b7e850bbe92b0edb26bcf563e9f3d5"
  },
  {
    "path": "tokenizer_config.json",
    "size": 10369,
    "hash": "7c5194eecfd95a4dcbd6b4b502af785d2541fd65a388d1cae7ad43693c67b802"
  }
] as const

export const HASH_CHUNK_BYTES = 4 * 1024 * 1024

export function selectFiles(input: readonly File[]) {
  return inventory.map(({ path, size }) => {
    const matches = input.filter(file => file.name === path.split('/').at(-1) && file.size === size)
    if (matches.length !== 1) throw new Error('Select all six pinned local files')
    return matches[0]!
  })
}

export async function sha256File(
  file: Pick<Blob, 'size' | 'slice'>,
  chunkBytes = HASH_CHUNK_BYTES,
): Promise<string> {
  if (!Number.isInteger(chunkBytes) || chunkBytes <= 0) throw new RangeError('Invalid chunk size')
  await sodium.ready
  const state = sodium.crypto_hash_sha256_init()
  let offset = 0
  while (offset < file.size) {
    const end = Math.min(file.size, offset + chunkBytes)
    const chunk = new Uint8Array(await file.slice(offset, end).arrayBuffer())
    if (chunk.byteLength !== end - offset) throw new Error('Invalid model file')
    sodium.crypto_hash_sha256_update(state, chunk)
    offset = end
  }
  const digest = sodium.crypto_hash_sha256_final(state)
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('')
}

export async function verify(files: readonly File[]) {
  const assets = new Map<string, File>()
  for (const [i, file] of selectFiles(files).entries()) {
    const pin = inventory[i]!
    if (await sha256File(file) !== pin.hash) {
      throw new Error('Invalid model file')
    }
    assets.set(pin.path, file)
  }
  return assets
}

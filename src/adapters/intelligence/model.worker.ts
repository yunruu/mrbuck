import { verify } from './assets.ts'

type Job = { prompt: string; names?: readonly string[]; count: number }

const send = (type: string, data?: unknown) => self.postMessage({ channel: 'advice', type, data })
const CALIBRATION_MARGIN = 0.5
const NULL_MERCHANTS = ['N/A', '---'] as const
const nativeFetch = self.fetch.bind(self)

// Defense-in-depth: restrict worker global fetch to same-origin public AI runtime GETs only.
self.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const address = new URL(rawUrl, location.href)
  if (method !== 'GET' || address.origin !== location.origin || !address.pathname.startsWith('/ai-runtime/')) {
    return Promise.reject(new Error('Blocked worker fetch'))
  }
  return nativeFetch(input, init)
}

function logSumExp(values: readonly number[]) {
  if (!values.length) return NaN
  let max = -Infinity
  for (const v of values) {
    if (!Number.isFinite(v)) return NaN
    if (v > max) max = v
  }
  let sum = 0
  for (const v of values) sum += Math.exp(v - max)
  const out = max + Math.log(sum)
  return Number.isFinite(out) ? out : NaN
}

function candidateLogits(logits: Float32Array, tokenGroups: readonly (readonly number[])[]) {
  const raw = tokenGroups.map(ids => {
    const valid = ids.filter(id => id >= 0 && id < logits.length).map(id => logits[id]!)
    return logSumExp(valid)
  })
  if (!raw.length || raw.some(v => !Number.isFinite(v))) return null
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length
  return raw.map(v => v - mean)
}

async function start(files: File[], batches: Job[][]) {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
  if (!gpu || !(await gpu.requestAdapter())) throw new Error()
  const assets = await verify(files)
  send('verified')
  const url = '/ai-runtime/transformers.js'
  const { AutoModelForCausalLM, AutoTokenizer, Tensor, env } =
    await import(/* @vite-ignore */ url) as typeof import('@huggingface/transformers')
  Object.assign(env, {
    allowRemoteModels: false,
    allowLocalModels: true,
    localModelPath: '/models/',
    useBrowserCache: false,
    useWasmCache: false,
    useFSCache: false,
    fetch: async (input: string) => {
      const address = new URL(input, location.href)
      const prefix = '/models/qwen/'
      if (address.origin !== location.origin || !address.pathname.startsWith(prefix)) throw new Error()
      const file = assets.get(address.pathname.slice(prefix.length))
      return file ? new Response(file, { headers: { 'Content-Length': String(file.size) } }) :
        new Response(null, { status: 404 })
    },
  })
  Object.assign(env.backends.onnx.wasm!, { numThreads: 1, wasmPaths: location.origin + '/ai-runtime/' })
  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained('qwen', { local_files_only: true }),
    AutoModelForCausalLM.from_pretrained('qwen', { device: 'webgpu', dtype: 'q4f16', local_files_only: true }),
  ])
  const keepOne = new Tensor('int64', BigInt64Array.from([1n]), [])
  try {
    send('loaded')
    const tokenSet = (label: string) => {
      const ids = new Set<number>()
      for (const variant of [label, ' ' + label]) {
        const encoded = tokenizer.encode(variant, { add_special_tokens: false })
        if (encoded.length) ids.add(Number(encoded[0]))
      }
      return [...ids]
    }
    const letterGroups = (count: number) => Array.from({ length: count }, (_, i) => tokenSet(String.fromCharCode(65 + i)))
    async function nextLogits(content: string, suffix: string) {
      if (content.length > 2500) throw new Error()
      const templateOptions = { tokenize: false, add_generation_prompt: true, enable_thinking: false } as const
      const formatted = String(tokenizer.apply_chat_template([{ role: 'user', content }], templateOptions)) + suffix
      const inputs = tokenizer(formatted)
      let out: {
        logits: { data: ArrayLike<number>; dims: number[]; dispose?: () => void }
        past_key_values?: { dispose?: () => Promise<void> }
      } | undefined
      try {
        out = await model({ ...inputs, num_logits_to_keep: keepOne }) as typeof out
        const vocab = out?.logits.dims.at(-1) ?? 0
        const raw = out?.logits.data
        if (!raw || vocab <= 0 || raw.length < vocab) throw new Error()
        const offset = raw.length - vocab
        const logits = new Float32Array(vocab)
        for (let i = 0; i < vocab; i++) logits[i] = Number(raw[offset + i])
        return logits
      } finally {
        await out?.past_key_values?.dispose?.()
        out?.logits.dispose?.()
        inputs.input_ids?.dispose?.()
        inputs.attention_mask?.dispose?.()
      }
    }

    // Cache content-free priors per unique category list and ordering for PMI calibration.
    const priorCache = new Map<string, {
      groups: number[][]
      letterMode: boolean
      fwdPrior: number[]
      revPrior: number[]
    }>()
    const buildCategoryPrompt = (merchant: string, ordered: readonly string[], letterMode: boolean) => letterMode
      ? ['Classify this merchant into one category. Reply with one uppercase letter only, no formatting.',
          ...ordered.map((n, i) => String.fromCharCode(65 + i) + '. ' + n),
          'Merchant: ' + JSON.stringify(merchant)].join('\n')
      : 'Classify this merchant into exactly one category from: ' + ordered.join(', ') +
        '.\nReply with the exact category name only, plain text, no formatting.\nMerchant: ' + JSON.stringify(merchant)

    async function getCalibration(names: readonly string[]) {
      const key = names.join('\u0000')
      const cached = priorCache.get(key)
      if (cached) return cached
      const nameGroups = names.map(tokenSet)
      const seen = new Set<number>()
      let disjoint = nameGroups.every(g => g.length > 0)
      for (const group of nameGroups) {
        for (const id of group) {
          if (seen.has(id)) disjoint = false
          seen.add(id)
        }
      }
      const letterMode = !disjoint
      const groups = letterMode ? letterGroups(names.length) : nameGroups
      const suffix = letterMode ? 'The letter is' : 'The category is'
      const reversed = [...names].reverse()
      const revGroups = letterMode ? groups : [...groups].reverse()
      const averagePrior = async (ordered: readonly string[], orderedGroups: readonly (readonly number[])[]) => {
        const totals = new Array<number>(ordered.length).fill(0)
        for (const placeholder of NULL_MERCHANTS) {
          const probs = candidateLogits(await nextLogits(buildCategoryPrompt(placeholder, ordered, letterMode), suffix), orderedGroups)
          if (!probs) throw new Error()
          for (let i = 0; i < totals.length; i++) totals[i]! += probs[i]! / NULL_MERCHANTS.length
        }
        return totals
      }
      const fwdPrior = await averagePrior(names, groups)
      const revPrior = await averagePrior(reversed, revGroups)
      const entry = { groups, letterMode, fwdPrior, revPrior }
      priorCache.set(key, entry)
      return entry
    }

    for (const batch of batches) {
      const start = performance.now()
      const answers: string[] = []
      if (batch.length > 20) throw new Error()
      for (const { prompt, names, count } of batch) {
        if (count < 1 || count > 16) throw new Error()
        if (!names) {
          if (count === 1) {
            answers.push('A')
            continue
          }
          const logits = await nextLogits(prompt, 'Answer:')
          const probs = candidateLogits(logits, letterGroups(count))
          if (!probs) {
            answers.push('')
            continue
          }
          let best = 0
          for (let i = 1; i < probs.length; i++) if (probs[i]! > probs[best]!) best = i
          answers.push(Number.isFinite(probs[best]!) ? String.fromCharCode(65 + best) : '')
          continue
        }
        if (names.length < 2 || names.length !== count) throw new Error()
        const cal = await getCalibration(names)
        const suffix = cal.letterMode ? 'The letter is' : 'The category is'
        const fwdProbs = candidateLogits(
          await nextLogits(buildCategoryPrompt(prompt, names, cal.letterMode), suffix),
          cal.groups,
        )
        const reversed = [...names].reverse()
        const revGroups = cal.letterMode ? cal.groups : [...cal.groups].reverse()
        const revProbs = candidateLogits(
          await nextLogits(buildCategoryPrompt(prompt, reversed, cal.letterMode), suffix),
          revGroups,
        )
        if (!fwdProbs || !revProbs) {
          answers.push('')
          continue
        }
        const scores = names.map((_, i) => {
          const revIndex = names.length - 1 - i
          const fwdPmi = fwdProbs[i]! - cal.fwdPrior[i]!
          const revPmi = revProbs[revIndex]! - cal.revPrior[revIndex]!
          return (fwdPmi + revPmi) / 2
        })
        if (scores.some(s => !Number.isFinite(s))) {
          answers.push('')
          continue
        }
        const ranked = scores.map((s, i) => ({ s, i })).sort((a, b) => b.s - a.s)
        const top = ranked[0]!
        const runner = ranked[1]!
        answers.push(top.s - runner.s >= CALIBRATION_MARGIN ? names[top.i]! : '')
      }
      send('batch', { answers, ms: performance.now() - start })
    }
  } finally {
    keepOne.dispose?.()
    await model.dispose()
  }
  send('done')
}

let started = false
self.onmessage = ({ data }) => {
  if (started) return
  started = true
  void start(data.files, data.batches).catch(() => send('failed'))
}

import { categoryRequest, type Request } from '../domain/advice.ts'
import { infer } from '../adapters/intelligence/session.ts'

// Frozen synthetic holdout matching tests/helpers/advice-corpus.ts (240 unresolved rows).
const GROUPS = [
  ['Dining', 'Noodle House', 'Kopi Stall', 'Cafe', 'Bakery', 'Sushi Bar', 'Bistro', 'Hawker Lunch', 'Pizza', 'Restaurant', 'Burger Grill'],
  ['Transport', 'MRT Fare', 'Taxi', 'City Bus', 'Rail Ticket', 'Airport Shuttle', 'Ride Hailing', 'Bus Fare', 'Cab', 'Train Pass', 'Ferry'],
  ['Groceries', 'Supermarket', 'Fresh Produce', 'Wet Market', 'Grocery Store', 'Vegetable Market', 'Fruit Market', 'Food Mart', 'Organic Grocer', 'Fresh Market', 'Farm Produce'],
  ['Utilities', 'Water Bill', 'Electricity Bill', 'Broadband Bill', 'Phone Bill', 'Gas Supply', 'Power Bill', 'Gas Bill', 'Sewerage Bill', 'Electricity Supply', 'Water Supply'],
  ['Health', 'Medical Clinic', 'Dental Clinic', 'Pharmacy', 'Hospital', 'Optician', 'Family Doctor', 'Physiotherapy', 'Health Screening', 'Dentist', 'Eye Clinic'],
  ['Shopping', 'Shoe Store', 'Clothing Store', 'Toy Store', 'Fashion Boutique', 'Furniture Store', 'Apparel', 'Bookstore', 'Electronics Store', 'Department Store', 'Sportswear'],
] as const

const PREFIXES = ['Banyan', 'Marina', 'Jade', 'Cove'] as const

function buildSyntheticWorkload() {
  const categories = GROUPS.map(([name], i) => ({ id: 'c' + i, name }))
  const unresolved = GROUPS.flatMap(([name, ...descriptors], i) =>
    descriptors.flatMap(word =>
      PREFIXES.map(prefix => {
        const merchant = prefix + ' ' + word
        const request = categoryRequest(merchant, categories)!
        return { name, expected: categories[i]!.id, request }
      }),
    ),
  )
  const gate1Batches: Request[][] = Array.from({ length: Math.ceil(unresolved.length / 20) }, (_, i) =>
    unresolved.slice(i * 20, i * 20 + 20).map(row => row.request),
  )
  const warmBatches: Request[][] = Array.from({ length: 30 }, (_, i) =>
    Array.from({ length: 20 }, (_, j) => unresolved[(i * 7 + j * 11) % unresolved.length]!.request),
  )
  return { categories, unresolved, gate1Batches, warmBatches }
}

function scoreGate1(
  answers: (string | null)[],
  categories: readonly { id: string; name: string }[],
  unresolved: readonly { name: string; expected: string }[],
) {
  const counts = categories.map(c => ({ name: c.name, correct: 0, wrong: 0, abstain: 0, falsePositive: 0 }))
  unresolved.forEach((row, i) => {
    const counter = counts.find(c => c.name === row.name)!
    const value = answers[i]
    if (value === null || value === undefined) counter.abstain++
    else if (value === row.expected) counter.correct++
    else {
      counter.wrong++
      const fp = counts[categories.findIndex(c => c.id === value)]
      if (fp) fp.falsePositive++
    }
  })
  const suggested = answers.filter(Boolean).length
  const correct = counts.reduce((v, c) => v + c.correct, 0)
  return {
    total: 300,
    rules: 60,
    unresolved: unresolved.length,
    correct,
    suggested,
    abstained: unresolved.length - suggested,
    precision: correct / Math.max(1, suggested),
    coverage: suggested / unresolved.length,
    counts,
  }
}

async function detectEnvironment() {
  const nav = navigator as Navigator & {
    deviceMemory?: number
    gpu?: { requestAdapter(): Promise<{ info?: Record<string, unknown> } | null> }
  }
  let webGpuAvailable = false
  let webGpuInfo: Record<string, unknown> | null = null
  if (nav.gpu) {
    try {
      const adapter = await nav.gpu.requestAdapter()
      webGpuAvailable = !!adapter
      if (adapter?.info) {
        const info = adapter.info
        webGpuInfo = {
          vendor: info.vendor ?? null,
          architecture: info.architecture ?? null,
          device: info.device ?? null,
          description: info.description ?? null,
        }
      }
    } catch {
      webGpuAvailable = false
    }
  }
  return {
    timestamp: new Date().toISOString(),
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    deviceMemoryGiB: nav.deviceMemory ?? null,
    isSecureContext: window.isSecureContext,
    hasGpuApi: !!nav.gpu,
    webGpuAvailable,
    webGpuInfo,
  }
}

function selectedFiles() {
  return ['aiConfig', 'aiWeights'].flatMap(id => {
    const el = document.getElementById(id) as HTMLInputElement | null
    return Array.from(el?.files ?? [])
  })
}

const statusEl = document.getElementById('status')!
const outputEl = document.getElementById('output')!
const runBtn = document.getElementById('btnRun') as HTMLButtonElement
const cancelBtn = document.getElementById('btnCancel') as HTMLButtonElement
const copyBtn = document.getElementById('btnCopy') as HTMLButtonElement
const includeGate1El = document.getElementById('includeGate1') as HTMLInputElement

let activeAbort: AbortController | undefined
let lastJson = ''

function setStatus(text: string) {
  statusEl.textContent = text
}

function showJson(data: unknown) {
  lastJson = JSON.stringify(data, null, 2)
  outputEl.textContent = lastJson
  copyBtn.disabled = false
}

copyBtn.onclick = async () => {
  if (!lastJson) return
  try {
    await navigator.clipboard.writeText(lastJson)
    setStatus('JSON copied to clipboard.')
  } catch {
    setStatus('Clipboard unavailable; select and copy the JSON text manually.')
  }
}

cancelBtn.onclick = () => {
  activeAbort?.abort()
}

runBtn.onclick = async () => {
  if (activeAbort) return
  const control = new AbortController()
  activeAbort = control
  runBtn.disabled = true
  cancelBtn.disabled = false
  const env = await detectEnvironment()
  const files = selectedFiles()
  const includeGate1 = includeGate1El.checked
  const { categories, unresolved, gate1Batches, warmBatches } = buildSyntheticWorkload()

  try {
    const jobs = includeGate1 ? [...gate1Batches, ...warmBatches] : [warmBatches[0]!, ...warmBatches]
    setStatus('Starting Gate 2 benchmark…')
    const mainRun = await infer(files, jobs, control.signal, msg => setStatus('Main run: ' + msg))
    if (control.signal.aborted) throw new Error('Cancelled by user')

    // Batch-boundary cancellation test
    setStatus('Testing batch-boundary cancellation…')
    const cancelCtrl = new AbortController()
    const onAbort = () => cancelCtrl.abort()
    control.signal.addEventListener('abort', onAbort, { once: true })
    let cancelBatches = 0
    let cancelStart = 0
    try {
      await infer(files, warmBatches.slice(0, 3), cancelCtrl.signal, msg => {
        if (msg.startsWith('Processed')) {
          cancelBatches++
          cancelStart = performance.now()
          cancelCtrl.abort()
        }
      })
    } catch {
      if (!cancelCtrl.signal.aborted) throw new Error('Model failed during batch-boundary cancellation test')
    } finally {
      control.signal.removeEventListener('abort', onAbort)
    }
    const batchCancelMs = cancelStart > 0 ? performance.now() - cancelStart : 0
    if (control.signal.aborted) throw new Error('Cancelled by user')

    // Mid-batch active cancellation test
    setStatus('Testing mid-batch active cancellation…')
    const midCtrl = new AbortController()
    const onMidAbort = () => midCtrl.abort()
    control.signal.addEventListener('abort', onMidAbort, { once: true })
    let midStart = 0
    let midTimer: ReturnType<typeof setTimeout> | undefined
    try {
      await infer(files, warmBatches.slice(0, 2), midCtrl.signal, msg => {
        if (msg === 'Processing locally') {
          midTimer = setTimeout(() => {
            midStart = performance.now()
            midCtrl.abort()
          }, 150)
        }
      })
    } catch {
      clearTimeout(midTimer)
      if (!midCtrl.signal.aborted) throw new Error('Model failed during mid-batch cancellation test')
    } finally {
      clearTimeout(midTimer)
      control.signal.removeEventListener('abort', onMidAbort)
    }
    const midCancelMs = midStart > 0 ? performance.now() - midStart : 0

    const warmOffset = includeGate1 ? gate1Batches.length : 1
    const warmupMs = includeGate1 ? null : mainRun.results[0]!.ms
    const times = mainRun.results.slice(warmOffset, warmOffset + 30).map(r => r.ms)
    const sorted = [...times].sort((a, b) => a - b)
    const p95Ms = sorted[Math.ceil(0.95 * sorted.length) - 1]!
    const medianMs = (sorted[14]! + sorted[15]!) / 2
    const quality = includeGate1
      ? scoreGate1(mainRun.results.slice(0, gate1Batches.length).flatMap(r => r.answers), categories, unresolved)
      : null

    const report = {
      benchmark: 'phase6-gate2-v1',
      environment: env,
      coldMs: mainRun.coldMs,
      warmupMs,
      releaseMs: mainRun.releaseMs,
      summary: {
        runs: times.length,
        minMs: sorted[0]!,
        medianMs,
        p95Ms,
        maxMs: sorted[sorted.length - 1]!,
      },
      times,
      cancellation: { batches: cancelBatches, ms: batchCancelMs },
      midCancellation: { aborted: midCtrl.signal.aborted, ms: midCancelMs },
      quality,
      gates: {
        warmP95Pass: p95Ms < 15000,
        cancelPass: cancelBatches === 1 && batchCancelMs < 2000 && midCtrl.signal.aborted && midCancelMs < 2000,
        releasePass: mainRun.releaseMs < 30000,
        qualityPass: quality ? (quality.precision >= 0.90 && quality.coverage >= 0.60) : null,
      },
    }
    showJson(report)
    setStatus(
      report.gates.warmP95Pass && report.gates.cancelPass && report.gates.releasePass
        ? 'Gate 2 benchmark PASSED on this device. Copy JSON below.'
        : 'Gate 2 benchmark completed with a threshold failure. Preserve JSON below.',
    )
  } catch (err) {
    const report = {
      benchmark: 'phase6-gate2-v1',
      environment: env,
      error: err instanceof Error ? err.message : String(err),
      aborted: control.signal.aborted,
    }
    showJson(report)
    setStatus('Benchmark stopped: ' + report.error)
  } finally {
    if (activeAbort === control) activeAbort = undefined
    runBtn.disabled = false
    cancelBtn.disabled = true
  }
}

void detectEnvironment().then(env => {
  outputEl.textContent = JSON.stringify({ benchmark: 'phase6-gate2-v1', environment: env, status: 'idle' }, null, 2)
})

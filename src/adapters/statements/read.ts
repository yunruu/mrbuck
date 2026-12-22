export type Table = { digest: string; rows: string[][] }
export const messages = {
  password: 'Missing or incorrect PDF password. Retry locally with the correct password.',
  scan: 'A page has no readable text. Scans are unsupported. Export a text PDF or CSV.',
  invalid: 'Cannot safely extract this file. Try UTF-8 CSV, a single visible values-only XLSX sheet, or a text PDF.',
  limit: 'File exceeds the local size or time limit. Export a smaller statement (up to 4 MiB).',
  cancelled: 'Import cancelled.',
}

export async function readStatement(file: File, password = '', signal?: AbortSignal): Promise<Table> {
  const format = file.name.split('.').pop()?.toLowerCase()
  if (!format || !['csv','xlsx','pdf'].includes(format)) throw new Error(messages.invalid)
  if (file.size > 4*1024*1024) throw new Error(messages.limit)
  const data = await file.arrayBuffer().catch(() => { throw new Error(messages.invalid) })
  if (signal?.aborted) throw new Error(messages.cancelled)
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./parser.worker.ts', import.meta.url), { type:'module' })
    const timer = setTimeout(() => finish('limit'), 20000)
    const cancel = () => finish('cancelled')
    function finish(result: Table | keyof typeof messages) {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      worker.terminate()
      if (typeof result === 'string') reject(new Error(messages[result]))
      else resolve(result)
    }
    signal?.addEventListener('abort', cancel, { once:true })
    worker.onerror = event => { event.preventDefault(); finish('invalid') }
    worker.onmessageerror = () => finish('invalid')
    worker.onmessage = event => {
      if (event.data?.type === 'statement-result') finish(event.data.result)
    }
    worker.postMessage({ format, data, password: format === 'pdf' ? password : '' }, [data])
  })
}

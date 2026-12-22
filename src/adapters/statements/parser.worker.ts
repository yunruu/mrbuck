/// <reference types="vite/client" />
import { bounded, csv, workbook } from './tabular.ts'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'

const respond = (result:unknown) => self.postMessage({type:'statement-result',result})
class EmptyPage extends Error {}

async function pdf(bytes: Uint8Array, password: string) {
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({ data:bytes, password, verbosity:0, disableFontFace:true,
    useWorkerFetch:false, useWasm:false, stopAtErrors:true, enableXfa:false })
  const rows: string[][] = []
  try {
    const doc = await task.promise
    if (doc.numPages > 100) throw new Error()
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const { items } = await page.getTextContent()
      const lines = new Map<number, { x:number; text:string }[]>()
      for (const item of items) {
        if (!('str' in item) || !item.str.trim()) continue
        const y = Math.round(item.transform[5])
        const line = lines.get(y) ?? []
        line.push({ x:item.transform[4], text:item.str.trim() })
        lines.set(y, line)
      }
      if (!lines.size) throw new EmptyPage()
      for (const [,line] of [...lines].sort(([a],[b]) => b-a)) {
        const parts = line.sort((a,b) => a.x-b.x).map(v => v.text)
        const joined = parts.join(' ')
        rows.push(joined.includes('|') ? joined.split('|').map(v => v.trim()) : parts)
      }
      page.cleanup()
      bounded(rows)
    }
    return bounded(rows)
  } finally {
    await task.destroy()
  }
}

self.onmessage = async ({ data: { data, password, format } }) => {
  try {
    const bytes = new Uint8Array(data)
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    const digest = Array.from(hash, n => n.toString(16).padStart(2,'0')).join('')
    const rows = format === 'csv' ? csv(bytes) : format === 'xlsx' ? await workbook(bytes) : await pdf(bytes,password)
    if (!rows.length) throw new Error()
    respond({ digest, rows })
  } catch (error) {
    respond(error instanceof EmptyPage ? 'scan' :
      error instanceof Error && error.name === 'PasswordException' ? 'password' : 'invalid')
  }
}

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { test, expect } from 'vitest'
import { write, utils } from 'xlsx'
import type { readStatement } from '../../src/adapters/statements/read.ts'
import type { extract } from '../../src/domain/ingestion/layouts.ts'

declare global {
  interface Window { readStatement:typeof readStatement; extract:typeof extract }
}

test('Chrome parses synthetic files locally, rejects scans and wrong passwords and clears drafts', async () => {
  const server = await createServer({configFile:'vite.harness.config.ts',cacheDir:resolve('node_modules/.vite-statements-test'),
    server:{ host:'localhost',port:0 },logLevel:'silent'})
  const browser = await chromium.launch({executablePath:process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless:true,args:['--disable-background-networking','--disable-sync']})
  try {
    await server.listen()
    const address = server.httpServer?.address()
    if (!address || typeof address === 'string') throw new Error('Missing server')
    const origin = 'http://localhost:'+address.port
    const page = await browser.newPage()
    const password = 'Synthetic-Private-407'
    const canaries = [password,'PDF_PRIVATE_726','PRIVATE_ROW_259','private-file','Bad-PW-12']
    const leaks:string[] = []
    const scan = (text:string) => canaries.some(c => text.includes(c))
    await page.context().route('**/*',route => {
      const req = route.request()
      if (new URL(req.url()).origin !== origin || req.method() !== 'GET' ||
        scan(req.url()+JSON.stringify(req.headers())+req.postData())) {
        leaks.push('request')
        return route.abort()
      }
      return route.continue()
    })
    page.on('console', msg => { if (scan(msg.text())) leaks.push('console') })
    page.on('pageerror', () => leaks.push('page error'))
    await page.goto(origin)
    await page.waitForFunction(() => !!window.__mrbuckHarness)
    const root = '/@fs/'+resolve('src')
    await page.addScriptTag({type:'module',content:`
      import {readStatement} from "${root}/adapters/statements/read.ts"
      import {extract} from "${root}/domain/ingestion/layouts.ts"
      Object.assign(window,{readStatement,extract})`})
    await page.waitForFunction(() => !!window.readStatement,undefined,{timeout:10000})
    const csv = 'UOB\nPost Date,Transaction Details,Amount,Currency\n15/01/2026,<img src=x onerror=alert(1)>PRIVATE_ROW_259,80.02,SGD\nTOTAL,80.02,0'
    const book = utils.book_new()
    utils.book_append_sheet(book,utils.aoa_to_sheet(csv.split('\n').map(row => row.split(','))))
    const xlsx = write(book,{type:'buffer',bookType:'xlsx'}) as Buffer
    const pdf = (name:string) => readFileSync('tests/fixtures/'+name+'.pdf')
    async function decode(bytes:Buffer, ext:string, secret='', cancel=false) {
      return page.evaluate(async ({bytes,ext,secret,cancel}) => {
        const start = performance.now()
        const controller = new AbortController()
        try {
          const file = new File([Uint8Array.from(bytes)],'private-file.'+ext)
          const pending = window.readStatement(file,secret,controller.signal)
          if (cancel) setTimeout(() => controller.abort(),0)
          const table = await pending
          const result = window.extract(table.rows)
          return { ms:Math.round(performance.now()-start),value:result.rows[0]?.amount?.minor,version:result.version }
        } catch (e) { return {error:(e as Error).message} }
      },{bytes:[...bytes],ext,secret,cancel})
    }
    const results = [await decode(Buffer.from(csv),'csv'),await decode(xlsx,'xlsx'),
      await decode(pdf('text'),'pdf'),await decode(pdf('protected'),'pdf',password)]
    console.log('Local parse ms',results.map(v => v.ms))
    for (const result of results) expect(result).toMatchObject({value:-8002})
    expect((await decode(pdf('protected'),'pdf','Bad-PW-12')).error).toMatch(/password/)
    expect((await decode(pdf('protected'),'pdf')).error).toMatch(/password/)
    expect((await decode(pdf('scan'),'pdf')).error).toMatch(/Scans/)
    expect((await decode(Buffer.from('bad'),'pdf')).error).toMatch(/extract/)
    expect((await decode(pdf('text'),'pdf','',true)).error).toMatch(/cancelled/)
    await page.evaluate(() => window.__mrbuckHarness!.vault.setupVault({passphrase:'synthetic-review-password'}).then(() => {}))
    const sweep = async () => {
      const stores = await page.evaluate(() => window.__mrbuckHarness!.dumpAllStorageText())
      expect(scan(JSON.stringify(stores))).toBe(false)
      expect(leaks).toEqual([])
    }
    await sweep()
  } finally {
    await browser.close()
    await server.close()
  }
})

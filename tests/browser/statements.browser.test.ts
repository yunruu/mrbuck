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
    page.setDefaultTimeout(5000)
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
    const review = page.locator('#statementReview')
    async function open() {
      await page.click('#openStatements')
      await review.getByLabel('Existing or new account').fill('Synthetic')
      await review.getByLabel('Month',{exact:true}).fill('2026-01')
    }
    async function load(bytes:Buffer,name:string) {
      await review.getByLabel('Statement',{exact:true}).setInputFiles({name,mimeType:'application/octet-stream',buffer:bytes})
      await review.getByText('Read locally').click()
    }
    await open()
    await review.getByText('Approve sample categories',{exact:false}).click()
    await page.getByText('Approved changes saved.').waitFor({timeout:5000})
    await open()
    await review.getByLabel('PDF password').fill(password)
    await load(pdf('protected'),'private-file.pdf')
    await review.getByText('1 added',{exact:false}).waitFor({timeout:5000})
    expect(await review.getByLabel('PDF password').inputValue()).toBe('')
    await review.getByText('Suggest categories locally').click()
    await review.getByText('Local AI unavailable.',{exact:false}).waitFor()
    expect(await review.getByText('Approve entire month').isEnabled()).toBe(true)
    await page.locator('#aiConfig').setInputFiles([
      {name:'config.json',mimeType:'application/json',buffer:Buffer.from('{}')},
    ])
    await review.getByText('Suggest categories locally').click()
    await review.getByText('Local AI unavailable.',{exact:false}).waitFor()
    expect(await review.getByText('Approve entire month').isEnabled()).toBe(true)
    await review.getByText('Cancel import').click()
    expect(await review.innerText()).toBe('')
    await open()
    await load(Buffer.from(csv),'private-file.csv')
    await review.getByText('1 added',{exact:false}).waitFor({timeout:5000})
    expect(await review.locator('img').count()).toBe(0)
    await review.locator('summary').click()
    await review.getByLabel('Signed amount',{exact:true}).fill('-90.00')
    await review.getByText('Update preview').click()
    expect(await review.getByText('Approve entire month').isDisabled()).toBe(true)
    await review.locator('summary').click()
    await review.getByLabel('Signed amount',{exact:true}).fill('-80.02')
    await review.getByLabel('Splits',{exact:false}).fill('food=-40,travel=-40.02')
    await review.getByText('Update preview').click()
    await review.getByText('Approve entire month').click()
    await page.getByText('Approved changes saved.').waitFor({timeout:5000})
    await sweep()
    await page.reload()
    await page.waitForFunction(() => !!window.__mrbuckHarness)
    await page.evaluate(() => window.__mrbuckHarness!.vault.unlockWithPassphrase('synthetic-review-password'))
    await open()
    await load(Buffer.from(csv),'private-file.csv')
    await review.getByText('1 skipped',{exact:false}).waitFor({timeout:5000})
    await review.getByText('Cancel import').click()
    await open()
    await load(Buffer.from('2026-01-10,Cafe,-9.00,SGD\n2026-01-12,Shop,-8.00,SGD'),'private-file.csv')
    await review.getByText('Confirm mapping').waitFor({timeout:5000})
    for (const [i,name] of ['date','merchant','amount','currency'].entries()) {
      await review.getByLabel(name,{exact:true}).selectOption(String(i))
    }
    await review.getByText('Confirm mapping').click()
    await review.getByText('2 added',{exact:false}).waitFor({timeout:5000})
    await review.locator('summary').first().click()
    await review.getByLabel('Currency',{exact:true}).first().fill('USD')
    await review.getByText('Update preview').click()
    expect(await review.getByText('Approve entire month').isDisabled()).toBe(true)
    await page.click('#btnLock')
    expect(await review.innerText()).toBe('')
    await sweep()
  } finally {
    await browser.close()
    await server.close()
  }
})

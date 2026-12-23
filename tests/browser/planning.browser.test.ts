import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { test, expect } from 'vitest'

test('local interactive plan stays private across discard, approval, reload and lock',async () => {
  const server = await createServer({configFile:'vite.harness.config.ts',cacheDir:resolve('node_modules/.vite-planning-test'),
    server:{ host:'localhost',port:0 },logLevel:'silent'})
  const browser = await chromium.launch({executablePath:process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless:true,args:['--disable-background-networking','--disable-sync']})
  try {
    await server.listen()
    const address = server.httpServer?.address()
    if (!address || typeof address==='string') throw new Error('Missing server')
    const origin = 'http://localhost:'+address.port
    const page = await browser.newPage()
    page.setDefaultTimeout(6000)
    const privateText = 'PLANNING_PRIVATE_78423'
    const violations:string[] = []
    await page.context().route('**/*',route=>{
      const req = route.request()
      if (new URL(req.url()).origin!==origin || req.method()!=='GET' ||
        (req.url()+JSON.stringify(req.headers())+req.postData()).includes(privateText) ||
        /transformers|onnxruntime|inference/.test(req.url())) {
        violations.push('request')
        return route.abort()
      }
      return route.continue()
    })
    page.on('console',m=>{if (m.text().includes(privateText)) violations.push('log')})
    page.on('pageerror',()=>violations.push('error'))
    await page.goto(origin)
    await page.waitForFunction(()=>!!window.__mrbuckHarness)
    await page.click('#btnSetup')
    await page.waitForFunction(()=>window.__mrbuckHarness!.vault.isUnlocked())
    const panel=page.locator('#planning')
    async function open() {
      await page.fill('#planMonth','2027-01')
      await page.click('#openPlan')
      await panel.getByText('Add income',{exact:true}).waitFor()
    }
    async function sweep() {
      const raw = await page.evaluate(()=>window.__mrbuckHarness!.dumpAllStorageText())
      expect(JSON.stringify(raw).includes(privateText)).toBe(false)
      expect(violations).toEqual([])
    }
    await page.fill('#planningCategory',privateText)
    await page.click('#addPlanningCategory')
    await page.getByText('Category saved.',{exact:false}).waitFor()
    await open()
    expect(await panel.innerText()).toContain('Unknown')
    await panel.getByText('Add income',{exact:true}).click()
    await panel.getByLabel('Income name').fill(privateText)
    await panel.getByLabel('Monthly income').fill('4000')
    await panel.getByText('Compare savings goals',{exact:false}).click()
    await panel.getByText('Add goal',{exact:true}).click()
    await panel.getByLabel('Goal name').fill('Home')
    await panel.getByLabel('Target',{exact:true}).fill('800')
    expect(await panel.innerText()).toContain('$3200.00')
    await panel.getByText('Explain this plan locally').click()
    await panel.getByText('Local AI unavailable.',{exact:false}).waitFor()
    await panel.getByText('Approve proposal').click()
    await page.getByText('Saved. Reopen',{exact:false}).waitFor()
    await open()
    expect(await panel.getByText('Approve proposal').isDisabled()).toBe(true)
    await panel.getByText('Compare savings goals',{exact:false}).click()
    await panel.getByLabel('Compare reservation').press('End'); await panel.getByLabel('Compare reservation').press('Home')
    expect(await panel.innerText()).toContain('Plan headroom $4000.00')
    await panel.getByText('Reset scenario').click()
    await panel.getByText('Plan headroom $3200.00',{exact:false}).waitFor()
    await sweep()
    await page.reload()
    await page.waitForFunction(()=>!!window.__mrbuckHarness)
    await page.click('#btnUnlockPass')
    await page.waitForFunction(()=>window.__mrbuckHarness!.vault.isUnlocked())
    await open()
    expect(await panel.getByLabel('Income name').inputValue()).toBe(privateText)
    await panel.getByText('Discard and exit').click()
    await page.fill('#planMonth','2027-02')
    await page.click('#openPlan')
    await panel.getByText('Review prior recurring amounts and goals').click()
    expect(await panel.getByLabel('Income name').inputValue()).toBe(privateText)
    expect(await panel.getByLabel('Income status').inputValue()).toBe('estimated')
    await page.click('#btnLock')
    expect(await panel.innerText()).toBe('')
    await sweep()
  } finally {
    await browser.close()
    await server.close()
  }
})

import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { expect, test } from 'vitest'
import type { LedgerVault } from '../../src/adapters/storage/ledger-vault.ts'

declare global {
  interface Window { testLedgerVault: typeof LedgerVault }
}

test('Chrome persists approved changes across reload without plaintext storage or outbound requests', async () => {
  const server = await createServer({
    configFile: 'vite.harness.config.ts',
    cacheDir: resolve('node_modules/.vite-ledger-test'),
    server: { host: 'localhost', port: 0 },
    logLevel: 'silent',
  })
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--no-first-run', '--disable-background-networking', '--disable-sync'],
  })
  try {
    await server.listen()
    const address = server.httpServer?.address()
    if (!address || typeof address === 'string') throw new Error('Missing test server')
    const origin = 'http://localhost:' + address.port
    const page = await browser.newPage()
    const canary = 'LEDGER_PRIVATE_MERCHANT_39157'
    const violations: string[] = []
    await page.route('**/*', route => {
      const req = route.request()
      if (new URL(req.url()).origin !== origin || req.method() !== 'GET'
        || [req.url(), JSON.stringify(req.headers()), req.postData()].some(value => value?.includes(canary))) {
        violations.push('unexpected request')
        return route.abort()
      }
      return route.continue()
    })
    page.on('console', message => { if (message.text().includes(canary)) violations.push('console') })
    page.on('pageerror', () => { violations.push('page error') })
    const moduleUrl = '/@fs/' + resolve('src/adapters/storage/ledger-vault.ts')
    for (const first of [true, false]) {
      if (first) await page.goto(origin)
      else await page.reload()
      await page.waitForFunction(() => !!window.__mrbuckHarness)
      await page.addScriptTag({ type: 'module',
        content: `import { LedgerVault } from ${JSON.stringify(moduleUrl)}; window.testLedgerVault = LedgerVault` })
      await page.waitForFunction(() => !!window.testLedgerVault, undefined, { timeout: 5000 })
      const result = await page.evaluate(async ({ first, canary }) => {
        const harness = window.__mrbuckHarness!
        const adapter = new window.testLedgerVault(harness.vault)
        const passphrase = 'synthetic-ledger-browser-2026'
        if (first) {
          await harness.vault.setupVault({ passphrase })
          await adapter.commit(0, [
            { type: 'account', id: 'a', mode: 'statement' },
            { type: 'category', id: 'c', name: 'Cafe' },
            { type: 'add', account: 'a', id: '1', posted: '2026-12-22', status: 'recorded',
              amount: { currency: 'SGD', scale: 2, minor: -75 }, signals: { merchant: canary } },
            { type: 'decide', id: '1', scope: 'remember', category: 'c' },
          ], true)
        } else await harness.vault.unlockWithPassphrase(passphrase)
        const ledger = await adapter.read()
        const net = ledger.totals().net
        const reason = ledger.suggest({ merchant: canary }).reason
        harness.vault.lock()
        const storage = JSON.stringify(await harness.dumpAllStorageText())
        return { leaks: storage.includes(canary) || storage.includes(btoa(canary)),
          net, reason }
      }, { first, canary })
      expect(result).toEqual({ leaks: false, net: -75, reason: 'learned' })
    }
    expect(violations).toEqual([])
  } finally {
    await browser.close()
    await server.close()
  }
})

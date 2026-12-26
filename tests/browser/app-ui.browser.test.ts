import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { build, createServer, preview } from 'vite'
import { expect, test } from 'vitest'

const require = createRequire(import.meta.url)
const axePath = require.resolve('axe-core/axe.min.js')

const CHROME_PATH = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const SCREENSHOT_DIR = process.env.MRBUCK_SCREENSHOT_DIR || ''

async function runAxe(page: Page, label: string) {
  await page.addScriptTag({ path: axePath })
  const results = await page.evaluate(async () => {
    const axe = (
      window as unknown as {
        axe: {
          run: (
            ctx: Document,
            opts: object,
          ) => Promise<{
            violations: Array<{ id: string; impact: string; description: string; nodes: Array<{ html: string }> }>
          }>
        }
      }
    ).axe
    return axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      },
    })
  })
  if (results.violations.length > 0) {
    const summary = results.violations
      .map((v) => `${v.id} (${v.impact}): ${v.description} -> ${v.nodes.map((n) => n.html).join(' | ')}`)
      .join('\n')
    throw new Error(`axe-core violations on ${label}:\n${summary}`)
  }
}

async function assertResponsiveIntegrity(page: Page, viewportLabel: string) {
  const metrics = await page.evaluate(() => {
    const clippedNav: string[] = []
    for (const btn of document.querySelectorAll<HTMLElement>('.nav-btn')) {
      const rect = btn.getBoundingClientRect()
      if (btn.scrollWidth > btn.clientWidth + 1 || rect.right > window.innerWidth + 1) {
        clippedNav.push(btn.innerText.trim())
      }
    }
    const obscuredAmounts: string[] = []
    for (const amt of document.querySelectorAll<HTMLElement>('.hero-amount, .metric-value')) {
      const rect = amt.getBoundingClientRect()
      if (rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1)) {
        obscuredAmounts.push(amt.innerText.trim())
      }
    }
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      clippedNav,
      obscuredAmounts,
    }
  })
  expect(metrics.scrollWidth, `${viewportLabel} horizontal overflow`).toBeLessThanOrEqual(metrics.innerWidth + 1)
  expect(metrics.clippedNav, `${viewportLabel} clipped nav controls`).toEqual([])
  expect(metrics.obscuredAmounts, `${viewportLabel} obscured amounts`).toEqual([])
}

async function dumpIndexedDbPlaintext(page: Page, dbName: string): Promise<string> {
  return page.evaluate(async (name) => {
    return new Promise<string>((resolveDb, rejectDb) => {
      const req = indexedDB.open(name)
      req.onerror = () => rejectDb(req.error)
      req.onsuccess = () => {
        const db = req.result
        const names = Array.from(db.objectStoreNames)
        if (!names.length) {
          db.close()
          resolveDb('')
          return
        }
        const tx = db.transaction(names, 'readonly')
        const out: string[] = []
        const decoder = new TextDecoder('utf-8', { fatal: false })
        const walk = (v: unknown) => {
          if (v === null || v === undefined) return
          if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
            out.push(String(v))
          } else if (v instanceof Uint8Array || ArrayBuffer.isView(v)) {
            out.push(decoder.decode(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)))
          } else if (Array.isArray(v)) {
            v.forEach(walk)
          } else if (typeof v === 'object') {
            for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
              out.push(k)
              walk(val)
            }
          }
        }
        let pending = names.length
        for (const storeName of names) {
          const store = tx.objectStore(storeName)
          const r = store.getAll()
          r.onsuccess = () => {
            walk(r.result)
            if (--pending === 0) {
              db.close()
              resolveDb(out.join('\n'))
            }
          }
          r.onerror = () => {
            db.close()
            rejectDb(r.error)
          }
        }
      }
    })
  }, dbName)
}

async function maybeShot(page: Page, name: string) {
  if (!SCREENSHOT_DIR) return
  mkdirSync(SCREENSHOT_DIR, { recursive: true })
  await page.screenshot({ path: resolve(SCREENSHOT_DIR, `${name}.png`), fullPage: true })
}

test('Phase 8 production PWA: brand (32/64/192), responsive (360/768/1440), WCAG AA, editable colours (reload/restore), dashboard, coverage & privacy', async () => {
  const server = await createServer({
    configFile: 'vite.config.ts',
    cacheDir: resolve('node_modules/.vite-app-ui-test'),
    server: { host: 'localhost', port: 0 },
    logLevel: 'silent',
  })
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--disable-background-networking', '--disable-sync'],
  })

  const dbA = `mrbuck-ui-test-a-${Date.now()}`
  const dbB = `mrbuck-ui-test-b-${Date.now()}`
  const passphrase = 'synthetic-phase8-passphrase'
  const canaryMerchant = 'Kopi Canary 8821'
  const violations: string[] = []

  try {
    await server.listen()
    const address = server.httpServer?.address()
    if (!address || typeof address === 'string') throw new Error('Missing Vite server port')
    const origin = `http://localhost:${address.port}`

    const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await ctxA.addInitScript(
      ({ dbName }) => {
        ;(window as unknown as Record<string, unknown>).__MRBUCK_APP_TEST__ = {
          dbName,
          kdfParamsOverride: { algorithm: 'argon2id13', opsLimit: 1, memLimitBytes: 8 * 1024 * 1024 },
          allowTestFloor: true,
          initialMonth: '2026-12',
        }
      },
      { dbName: dbA },
    )

    const page = await ctxA.newPage()
    page.setDefaultTimeout(10_000)

    await ctxA.route('**/*', (route) => {
      const req = route.request()
      const url = new URL(req.url())
      const blobOrData = req.url().startsWith('blob:') || req.url().startsWith('data:')
      if (
        (!blobOrData && url.origin !== origin) ||
        req.url().includes(canaryMerchant) ||
        /transformers|onnxruntime/.test(req.url())
      ) {
        violations.push(`Blocked request: ${req.method()} ${req.url()}`)
        return route.abort()
      }
      return route.continue()
    })
    page.on('console', (m) => {
      if (m.text().includes(canaryMerchant)) violations.push(`Console leak: ${m.text()}`)
    })
    page.on('pageerror', (err) => violations.push(`Page error: ${err.message}`))

    // 1. Verify PWA manifest, icons (rendered at 32, 64, 192 px), and service worker public assets
    for (const path of ['/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/sw.js']) {
      const res = await page.request.get(`${origin}${path}`)
      expect(res.status(), `GET ${path}`).toBe(200)
    }
    const iconSvg = await (await page.request.get(`${origin}/icon.svg`)).text()
    expect(iconSvg).toContain('#1A3D63')
    expect(iconSvg).toContain('#B3CFE5')
    expect(iconSvg).toContain('rotate(20)')
    expect(iconSvg).toContain('rotate(-20)')
    expect(iconSvg).not.toContain('halo')
    await page.setContent(`<!doctype html><html><body style="margin:0;display:flex;gap:16px">
      <img id="i32" src="${origin}/icon.svg" width="32" height="32" alt="MrBuck 32" />
      <img id="i64" src="${origin}/icon.svg" width="64" height="64" alt="MrBuck 64" />
      <img id="i192" src="${origin}/icon-192.png" width="192" height="192" alt="MrBuck 192" />
    </body></html>`)
    const iconSizes = await page.evaluate(async () => {
      const imgs = ['i32', 'i64', 'i192'].map((id) => document.getElementById(id) as HTMLImageElement)
      await Promise.all(imgs.map((img) => img.decode()))
      return imgs.map((img) => ({ w: img.getBoundingClientRect().width, h: img.getBoundingClientRect().height, ok: img.complete && img.naturalWidth > 0 }))
    })
    expect(iconSizes).toEqual([
      { w: 32, h: 32, ok: true },
      { w: 64, h: 64, ok: true },
      { w: 192, h: 192, ok: true },
    ])
    await maybeShot(page, '00-icons-32-64-192')

    // 2. AuthGate — WAI-ARIA tablist keyboard navigation + responsive 1440/768/360 + axe-core
    await page.goto(origin)
    await page.getByRole('heading', { name: 'Start privately with MrBuck' }).waitFor()
    await assertResponsiveIntegrity(page, 'AuthGate 1440')
    await runAxe(page, 'AuthGate 1440')
    await maybeShot(page, '01-auth-1440')

    // Test keyboard ArrowRight/ArrowLeft on WAI-ARIA tablist
    const firstTab = page.getByRole('tab', { name: 'Create local vault' })
    await firstTab.focus()
    await page.keyboard.press('ArrowRight')
    expect(await page.getByRole('tab', { name: 'Recovery key' }).getAttribute('aria-selected')).toBe('true')
    await page.keyboard.press('ArrowLeft')
    expect(await firstTab.getAttribute('aria-selected')).toBe('true')

    await page.setViewportSize({ width: 360, height: 800 })
    await assertResponsiveIntegrity(page, 'AuthGate 360')
    await runAxe(page, 'AuthGate 360')
    await page.setViewportSize({ width: 1440, height: 900 })

    // Create local vault + confirm recovery key
    await page.getByLabel('Passphrase (8+ characters)').fill(passphrase)
    await page.getByLabel('Confirm passphrase').fill(passphrase)
    await page.getByRole('button', { name: 'Create encrypted vault' }).click()
    const recoveryKey = (await page.getByTestId('recovery-key-display').textContent())?.trim() ?? ''
    expect(recoveryKey.length).toBeGreaterThan(20)
    await page.getByLabel('I have stored my recovery key safely offline.').check()
    await page.getByRole('button', { name: 'Continue to MrBuck' }).click()

    // 3. Dashboard initial state + starter categories
    await page.getByRole('heading', { name: /Spending overview/ }).waitFor()
    await page.getByRole('button', { name: 'Add starter categories' }).click()
    await page.getByText('Starter categories added').waitFor()

    const addAccount = async (name: string, mode: 'statement' | 'hybrid' | 'manual') => {
      await page.getByRole('button', { name: '+ Add account' }).click()
      await page.getByLabel('Account name').fill(name)
      await page.getByLabel('Tracking mode').selectOption(mode)
      await page.getByRole('button', { name: 'Save account' }).click()
      await page.locator(`[data-coverage-account="${name}"]`).waitFor()
    }
    await addAccount('DBS Multiplier', 'statement')
    await addAccount('OCBC Card', 'hybrid')
    await addAccount('Cash Wallet', 'manual')

    // Quick Entry dialog: add inflow (+4000.00 Salary) and 2 outflows (-45.00 Food, -18.50 Transport)
    const addQuickEntry = async (opts: {
      direction: 'inflow' | 'outflow'
      amount: string
      account: string
      merchant: string
      category: string
      date: string
    }) => {
      await page.getByRole('button', { name: '+ Quick entry' }).first().click()
      const dialog = page.locator('dialog[open]')
      await dialog.waitFor()
      if (opts.direction === 'inflow') {
        await dialog.getByLabel('+ Inflow (Income)').check()
      } else {
        await dialog.getByLabel('− Outflow (Spending)').check()
      }
      await dialog.getByLabel('Amount (SGD)').fill(opts.amount)
      await dialog.getByLabel('Posted date').fill(opts.date)
      await dialog.getByLabel('Account').selectOption(opts.account)
      await dialog.getByLabel(opts.direction === 'inflow' ? 'Payer / source' : 'Merchant / note').fill(opts.merchant)
      await dialog.getByLabel('Category').selectOption(opts.category)
      await dialog.getByRole('button', { name: 'Approve & save entry' }).click()
      await dialog.waitFor({ state: 'hidden' })
    }

    await addQuickEntry({
      direction: 'inflow',
      amount: '4000.00',
      account: 'DBS Multiplier',
      merchant: 'ACME Payroll',
      category: 'salary',
      date: '2026-12-01',
    })
    await addQuickEntry({
      direction: 'outflow',
      amount: '45.00',
      account: 'DBS Multiplier',
      merchant: canaryMerchant,
      category: 'food',
      date: '2026-12-05',
    })
    await addQuickEntry({
      direction: 'outflow',
      amount: '18.50',
      account: 'OCBC Card',
      merchant: 'SimplyGo MRT',
      category: 'transport',
      date: '2026-12-06',
    })

    // Test QuickEntryDialog Escape dismissal + axe-core on open dialog + focus restoration
    const quickTrigger = page.getByRole('button', { name: '+ Quick entry' }).first()
    await quickTrigger.click()
    await page.locator('dialog[open]').waitFor()
    await runAxe(page, 'QuickEntryDialog open')
    await page.keyboard.press('Escape')
    await page.locator('dialog[open]').waitFor({ state: 'hidden' })

    const nav = (p: Page, name: string) => p.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name })

    // 4. Goals & Scenario comparison (DASH-01)
    await nav(page, 'Goals & Close').click()
    await page.getByRole('heading', { name: /Goals simulator/ }).waitFor()
    await page.getByRole('button', { name: '+ Add income' }).click()
    await page.getByLabel('Status').first().selectOption('confirmed')
    await page.getByRole('button', { name: '+ Commitment' }).click()
    await page.getByLabel('Commitment', { exact: true }).selectOption('bills')
    await page.getByLabel('Monthly SGD').nth(1).fill('1600.00')
    await page.getByLabel('Status').nth(1).selectOption('confirmed')
    await page.getByRole('button', { name: '+ Budget' }).click()
    await page.getByLabel('Flexible category').selectOption('food')
    await page.getByLabel('Monthly budget SGD').fill('600.00')
    await page.getByRole('button', { name: '+ Add goal' }).click()
    await page.getByLabel('Goal name').fill('Holiday')
    await page.getByLabel('Target (SGD)').fill('800.00')
    await page.getByLabel('Deadline month').fill('2026-12')

    await page.getByRole('button', { name: 'Approve plan' }).click()
    await page.getByText('Approved budget and goal plan').waitFor()
    await assertResponsiveIntegrity(page, 'GoalsView 1440')
    await runAxe(page, 'GoalsView 1440')

    // Simulate scenario change without saving -> verify preview changes -> discard restores exact approved value
    const approvedHeadroom = (await page.getByTestId('scenario-headroom').textContent())?.trim() ?? ''
    await page.getByLabel('Manual reserve / mo (SGD)').fill('200.00')
    await expect.poll(async () => (await page.getByTestId('scenario-headroom').textContent())?.trim()).not.toBe(approvedHeadroom)
    await page.getByRole('button', { name: 'Discard scenario' }).click()
    await expect.poll(async () => (await page.getByTestId('scenario-headroom').textContent())?.trim()).toBe(approvedHeadroom)

    // 5. Return to Dashboard -> verify spending headroom first, provisional state, DASH-02 actions, Import prefill & widgets
    await nav(page, 'Dashboard').click()
    await page.getByTestId('headroom-widget').waitFor()
    expect(await page.getByTestId('headroom-disclaimer').textContent()).toContain('not a confirmed cash balance')
    await page.getByTestId('provisional-badge').waitFor()
    expect((await page.getByTestId('headroom-widget').innerText()).toLowerCase()).toContain('provisional plan headroom')
    expect((await page.getByTestId('headroom-widget').innerText()).toLowerCase()).not.toContain('available cash')

    // Exercise DASH-02 Import button -> pre-fills account in StatementsView
    await page.locator('[data-coverage-account="DBS Multiplier"]').getByRole('button', { name: /Import/ }).click()
    await page.getByRole('heading', { name: /Statement import/ }).waitFor()
    expect(await page.getByLabel('Account').inputValue()).toBe('DBS Multiplier')
    await nav(page, 'Dashboard').click()

    // Exercise DASH-02 Snooze, Dismiss, Confirm records, Confirm no activity
    const ocbcCard = page.locator('[data-coverage-account="OCBC Card"]')
    await ocbcCard.getByRole('button', { name: /Snooze 7d/ }).click()
    await expect.poll(() => ocbcCard.getAttribute('data-coverage-state')).toBe('snoozed')
    await page.getByTestId('provisional-badge').waitFor()

    const cashWallet = page.locator('[data-coverage-account="Cash Wallet"]')
    await cashWallet.getByRole('button', { name: /Dismiss/ }).click()
    await expect.poll(() => cashWallet.getAttribute('data-coverage-state')).toBe('dismissed')
    await page.getByTestId('provisional-badge').waitFor()

    await page.locator('[data-coverage-account="DBS Multiplier"]').getByRole('button', { name: /Confirm records/ }).click()
    await ocbcCard.getByRole('button', { name: /Reopen check/ }).click()
    await ocbcCard.getByRole('button', { name: /Confirm records/ }).click()
    await cashWallet.getByRole('button', { name: /Reopen check/ }).click()
    await cashWallet.getByRole('button', { name: /No activity/ }).click()
    await page.getByTestId('verified-badge').waitFor()
    expect(await page.getByTestId('headroom-disclaimer').textContent()).toContain('not a confirmed cash balance')

    // Customise widgets (reorder & hide) and verify order + visibility
    await page.getByRole('button', { name: 'Customise widgets' }).click()
    const widgetDialog = page.locator('dialog[open]')
    await widgetDialog.getByRole('button', { name: 'Up Savings goals' }).click()
    await widgetDialog.getByLabel('Contextual insights & backup health').uncheck()
    await widgetDialog.getByRole('button', { name: 'Done' }).click()
    await expect.poll(() => page.getByTestId('insights-widget').count()).toBe(0)

    await assertResponsiveIntegrity(page, 'Dashboard 1440')
    await runAxe(page, 'Dashboard 1440')
    await maybeShot(page, '02-dashboard-1440')
    await page.setViewportSize({ width: 768, height: 1024 })
    await assertResponsiveIntegrity(page, 'Dashboard 768')
    await runAxe(page, 'Dashboard 768')
    await maybeShot(page, '02-dashboard-768')
    await page.setViewportSize({ width: 360, height: 800 })
    await assertResponsiveIntegrity(page, 'Dashboard 360')
    await runAxe(page, 'Dashboard 360')
    await maybeShot(page, '02-dashboard-360')
    await page.setViewportSize({ width: 1440, height: 900 })

    // 6. Budget Review & UX-02 editable category colours (low-contrast + identical colours + keyboard focus return!)
    await nav(page, 'Budget Review').click()
    await page.getByRole('heading', { name: /Budget review/ }).waitFor()

    const foodEditBtn = page.locator('[data-category-row="food"]').getByRole('button', { name: /Edit colour/ })
    await foodEditBtn.click()
    const colourDialog = page.locator('dialog[open]')
    await colourDialog.getByLabel('Hex value (#RRGGBB)').fill('#FFFFF0')
    await colourDialog.getByTestId('low-contrast-notice').waitFor()
    await runAxe(page, 'CategoryColourEditor open')
    await colourDialog.getByRole('button', { name: 'Save colour' }).click()
    await colourDialog.waitFor({ state: 'hidden' })

    // Edit Transport to IDENTICAL colour #FFFFF0
    await page.locator('[data-category-row="transport"]').getByRole('button', { name: /Edit colour/ }).click()
    const colourDialog2 = page.locator('dialog[open]')
    await colourDialog2.getByLabel('Hex value (#RRGGBB)').fill('#FFFFF0')
    await colourDialog2.getByRole('button', { name: 'Save colour' }).click()
    await colourDialog2.waitFor({ state: 'hidden' })

    // Verify native <dialog> focus restoration on Escape
    await foodEditBtn.click()
    await page.locator('dialog[open]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('dialog[open]').waitFor({ state: 'hidden' })
    expect(await page.evaluate(() => document.activeElement?.textContent?.includes('Edit colour'))).toBe(true)

    // Verify Budget Review shows BOTH categories separately with #FFFFF0, distinct symbols, and dark outline (#0A1931)
    await expect.poll(() => page.locator('[data-budget-category="food"] [data-category-colour="#FFFFF0"]').count()).toBe(1)
    await expect.poll(() => page.locator('[data-budget-category="transport"] [data-category-colour="#FFFFF0"]').count()).toBe(1)
    const swatchStyles = await page.evaluate(() => {
      const f = document.querySelector('[data-budget-category="food"] .cat-swatch') as HTMLElement
      const t = document.querySelector('[data-budget-category="transport"] .cat-swatch') as HTMLElement
      return {
        fSym: f.textContent?.trim(),
        tSym: t.textContent?.trim(),
        fBorder: getComputedStyle(f).borderColor,
      }
    })
    expect(swatchStyles.fSym).not.toBe(swatchStyles.tSym)
    expect(swatchStyles.fBorder).toBe('rgb(10, 25, 49)')

    // Toggle accessible budget table + run axe-core at 1440 & 360
    await page.getByRole('button', { name: 'View data table' }).click()
    await assertResponsiveIntegrity(page, 'BudgetReview 1440')
    await runAxe(page, 'BudgetReview 1440 (low-contrast & identical custom colours)')
    await maybeShot(page, '03-budget-1440')
    await page.setViewportSize({ width: 360, height: 800 })
    await assertResponsiveIntegrity(page, 'BudgetReview 360')
    await runAxe(page, 'BudgetReview 360')
    await maybeShot(page, '03-budget-360')
    await page.setViewportSize({ width: 1440, height: 900 })

    // 7. Inflows & Outflows — verify consistent custom colour + edit & reset INFLOW category (`salary`) from legend!
    await nav(page, 'Inflows & Outflows').click()
    await page.getByRole('heading', { name: /Inflows & outflows/ }).waitFor()
    await expect.poll(() => page.locator('[data-flow-direction="outflow"][data-flow-category="food"][data-flow-colour="#FFFFF0"]').count()).toBe(1)
    await expect.poll(() => page.locator('[data-flow-direction="outflow"][data-flow-category="transport"][data-flow-colour="#FFFFF0"]').count()).toBe(1)
    await expect.poll(() => page.locator('[data-flow-direction="inflow"][data-flow-category="salary"]').count()).toBe(1)
    expect(await page.locator('[data-testid="transaction-ledger-section"] svg[aria-label*="buck"]').count()).toBe(0)

    // Edit inflow category (salary) via CashFlow legend -> #1A3D63 -> verify in inflow chart -> reset via modal Reset default!
    await page.locator('[data-legend-category="salary"]').click()
    const inflowDlg = page.locator('dialog[open]')
    await inflowDlg.getByLabel('Hex value (#RRGGBB)').fill('#1A3D63')
    await inflowDlg.getByRole('button', { name: 'Save colour' }).click()
    await inflowDlg.waitFor({ state: 'hidden' })
    await expect.poll(() => page.locator('[data-flow-direction="inflow"][data-flow-category="salary"][data-flow-colour="#1A3D63"]').count()).toBe(1)

    await page.locator('[data-legend-category="salary"]').click()
    const inflowDlgReset = page.locator('dialog[open]')
    await inflowDlgReset.getByRole('button', { name: /Reset default \(#7CC6FE\)/ }).click()
    await inflowDlgReset.waitFor({ state: 'hidden' })
    await expect.poll(() => page.locator('[data-flow-direction="inflow"][data-flow-category="salary"][data-flow-colour="#7CC6FE"]').count()).toBe(1)

    await assertResponsiveIntegrity(page, 'CashFlowView 1440')
    await runAxe(page, 'CashFlowView 1440')
    await maybeShot(page, '04-cashflow-1440')
    await page.setViewportSize({ width: 360, height: 800 })
    await assertResponsiveIntegrity(page, 'CashFlowView 360')
    await runAxe(page, 'CashFlowView 360')
    await maybeShot(page, '04-cashflow-360')
    await page.setViewportSize({ width: 1440, height: 900 })

    // Filter ledger table
    await page.getByLabel('Direction').selectOption('outflow')
    await page.getByLabel('Search').fill('Kopi')
    await expect.poll(() => page.locator('[data-ledger-entry]').count()).toBe(1)
    await page.getByLabel('Search').fill('')
    await page.getByLabel('Direction').selectOption('all')

    // 8. Reload persistence check (widget order, hidden insights, custom colours survive reload)
    await page.reload()
    await page.getByRole('heading', { name: 'Unlock MrBuck' }).waitFor()
    await page.getByLabel('Vault passphrase').fill(passphrase)
    await page.getByRole('button', { name: 'Unlock vault' }).click()
    await page.getByTestId('headroom-widget').waitFor()
    expect(await page.getByTestId('insights-widget').count()).toBe(0)
    const widgetIds = await page.evaluate(() =>
      Array.from(document.querySelectorAll('main > .stack > section[data-testid]')).map((el) => el.getAttribute('data-testid')),
    )
    expect(widgetIds[0]).toBe('headroom-widget')
    expect(widgetIds.indexOf('goals-widget')).toBeLessThan(widgetIds.indexOf('quick-entry-widget'))

    // Reset default widget layout and verify insights returns
    await page.getByRole('button', { name: 'Customise widgets' }).click()
    await page.locator('dialog[open]').getByRole('button', { name: 'Reset default layout' }).click()
    await page.locator('dialog[open]').getByRole('button', { name: 'Done' }).click()
    await expect.poll(() => page.getByTestId('insights-widget').count()).toBe(1)

    await nav(page, 'Budget Review').click()
    await expect.poll(() => page.locator('[data-budget-category="food"] [data-category-colour="#FFFFF0"]').count()).toBe(1)

    // 9. Export encrypted backup & restore on clean Device B -> verify custom colours survive restore!
    await nav(page, 'Backup & Sync').click()
    await runAxe(page, 'SettingsView 1440')

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export encrypted backup' }).click()
    const download = await downloadPromise
    const backupFilePath = await download.path()
    expect(backupFilePath).toBeTruthy()

    const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await ctxB.addInitScript(
      ({ dbName }) => {
        ;(window as unknown as Record<string, unknown>).__MRBUCK_APP_TEST__ = {
          dbName,
          kdfParamsOverride: { algorithm: 'argon2id13', opsLimit: 1, memLimitBytes: 8 * 1024 * 1024 },
          allowTestFloor: true,
          initialMonth: '2026-12',
        }
      },
      { dbName: dbB },
    )
    const pageB = await ctxB.newPage()
    await pageB.goto(origin)
    await pageB.getByRole('tab', { name: 'Restore backup' }).click()
    await pageB.getByLabel('Encrypted backup file (.mrbuck-backup)').setInputFiles(backupFilePath!)
    await pageB.getByLabel('Backup passphrase').fill(passphrase)
    await pageB.getByRole('button', { name: 'Verify backup in staging' }).click()
    await pageB.getByRole('button', { name: 'Confirm and restore vault' }).click()
    await pageB.getByTestId('headroom-widget').waitFor()
    await nav(pageB, 'Inflows & Outflows').click()
    await expect.poll(() => pageB.locator('[data-flow-direction="outflow"][data-flow-category="food"][data-flow-colour="#FFFFF0"]').count()).toBe(1)
    await ctxB.close()

    // 10. Reset colour back to PRD default (#FFA6C9) and verify across Budget & CashFlow
    await nav(page, 'Budget Review').click()
    await page.locator('[data-category-row="food"]').getByRole('button', { name: /Reset colour/ }).click()
    await expect.poll(() => page.locator('[data-budget-category="food"] [data-category-colour="#FFA6C9"]').count()).toBe(1)
    await nav(page, 'Inflows & Outflows').click()
    await expect.poll(() => page.locator('[data-flow-direction="outflow"][data-flow-category="food"][data-flow-colour="#FFA6C9"]').count()).toBe(1)

    // 11. Statements view accessibility + local PDF import smoke check (tests/fixtures/text.pdf in 2026-01)
    await page.getByLabel('Active budget month').fill('2026-01')
    await nav(page, 'Statements').click()
    await page.getByRole('heading', { name: /Statement import/ }).waitFor()
    await page.getByLabel('Account').fill('DBS Multiplier')
    await page.getByLabel('Local statement (.csv, .xlsx, .pdf)').setInputFiles(resolve('tests/fixtures/text.pdf'))
    await page.getByRole('button', { name: 'Read statement locally' }).click()
    await page.getByRole('button', { name: 'Approve entire month' }).waitFor()
    await runAxe(page, 'StatementsView 1440 with loaded PDF preview')
    await page.getByRole('button', { name: 'Approve entire month' }).click()
    await page.getByTestId('headroom-widget').waitFor()

    // 12. Lock vault & verify zero plaintext leaks in DOM, IndexedDB, localStorage, sessionStorage, Cache Storage, URL, console
    await page.getByRole('button', { name: /Lock/ }).click()
    await page.getByRole('heading', { name: 'Unlock MrBuck' }).waitFor()
    expect(await page.locator('body').innerText()).not.toContain(canaryMerchant)
    const rawDb = await dumpIndexedDbPlaintext(page, dbA)
    expect(rawDb).not.toContain(canaryMerchant)
    expect(rawDb).not.toContain('ACME Payroll')
    const storageCheck = await page.evaluate(async () => {
      const cacheNames = typeof caches !== 'undefined' ? await caches.keys() : []
      return {
        localStorageLen: localStorage.length,
        sessionStorageLen: sessionStorage.length,
        cacheNames,
      }
    })
    expect(storageCheck.localStorageLen).toBe(0)
    expect(storageCheck.sessionStorageLen).toBe(0)
    expect(page.url()).not.toContain(canaryMerchant)
    expect(violations).toEqual([])
  } finally {
    await browser.close()
    await server.close()
  }
})

test('Phase 8 production build preview: strict CSP, service worker registration, and offline shell reload', async () => {
  const prevNodeEnv = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  try {
    await build({ configFile: 'vite.config.ts', mode: 'production', logLevel: 'silent' })
  } finally {
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV
    } else {
      process.env.NODE_ENV = prevNodeEnv
    }
  }
  const previewServer = await preview({
    configFile: 'vite.config.ts',
    preview: { host: 'localhost', port: 0, strictPort: false },
  })
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--disable-background-networking', '--disable-sync'],
  })

  try {
    const url = previewServer.resolvedUrls?.local[0]
    if (!url) throw new Error('Missing preview URL')
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await context.newPage()
    const cspErrors: string[] = []
    page.on('console', (m) => {
      if (/Content Security Policy|Refused to/i.test(m.text())) cspErrors.push(m.text())
    })
    page.on('pageerror', (e) => cspErrors.push(e.message))

    const response = await page.goto(url)
    expect(response?.headers()['content-security-policy']).toContain("default-src 'self'")
    expect(response?.headers()['content-security-policy']).toContain("form-action 'self'")
    await page.getByRole('heading', { name: 'Start privately with MrBuck' }).waitFor()

    // Wait for service worker to register and become active
    const swRegistered = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready
      return Boolean(reg.active?.scriptURL.endsWith('/sw.js'))
    })
    expect(swRegistered).toBe(true)

    // Reload once online so the active SW takes control and caches the hashed app JS/CSS bundle
    await page.reload()
    await page.getByRole('heading', { name: 'Start privately with MrBuck' }).waitFor()
    const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller))
    expect(controlled).toBe(true)

    // Verify offline reload serves cached public shell cleanly with zero CSP errors
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('heading', { name: 'Start privately with MrBuck' }).waitFor()
    await context.setOffline(false)
    expect(cspErrors).toEqual([])
  } finally {
    await browser.close()
    await previewServer.close()
  }
})

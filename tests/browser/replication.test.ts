import { resolve } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { createServer } from 'vite'
import { expect, test } from 'vitest'

const canary = 'PRIVATE_TEA_78423'

declare global {
  interface Window {
    peerAudit:{last?:RTCPeerConnection;block:boolean;blocked:number;unsafe:boolean}
    wireAudit:{skew:number;tamper:boolean;changed:number;frames:number[];hello:number}
  }
}

async function selectedPath(page:Page) {
  return page.evaluate(async () => {
    const pc = window.peerAudit.last
    if (!pc || pc.connectionState!=='connected') throw Error('Expected connected WebRTC peer')
    const stats = await pc.getStats()
    const transport = [...stats.values()].find(s=>s.type==='transport' && s.selectedCandidatePairId)
    const pair = stats.get(transport?.selectedCandidatePairId)
    if (!pair || pair.state!=='succeeded') throw Error('Missing active ICE candidate pair')
    return [stats.get(pair.localCandidateId).candidateType,stats.get(pair.remoteCandidateId).candidateType]
  })
}

// Inspect both directions independently of the application's setup parser.
async function observe(page:Page, origin:string, violations:string[]) {
  let offers = 0, answers = 0
  page.setDefaultTimeout(15_000)
  await page.addInitScript(() => {
    window.peerAudit = {block:false,blocked:0,unsafe:false}
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(config?:RTCConfiguration) {
        super(config)
        const audit = window.peerAudit
        audit.last = this
        for (const server of this.getConfiguration().iceServers ?? []) {
          if ([server.urls].flat().some(url=>!/^stun:/i.test(url))) audit.unsafe = true
        }
        this.addEventListener('signalingstatechange',()=>{
          if (audit.block && this.remoteDescription && this.signalingState!=='closed') {
            audit.blocked++
            this.close()
          }
        })
      }
    }
  })
  await page.context().route('**/*',route => {
    const req = route.request()
    if (new URL(req.url()).origin!==origin || req.method()!=='GET' ||
        /transformers|onnxruntime|inference|\.onnx\b/.test(req.url()) ||
        (req.url()+JSON.stringify(req.headers())+req.postData()).includes(canary)) {
      violations.push('request')
      return route.abort()
    }
    return route.continue()
  })
  page.on('console',msg => { if (msg.text().includes(canary)) violations.push('console') })
  page.on('pageerror',() => violations.push('page error'))
  page.on('websocket',ws => {
    const url = new URL(ws.url())
    if (url.origin!==origin.replace('http:', 'ws:') || url.hash || url.href.includes(canary)) {
      violations.push('socket destination')
    }
    // Vite opens a development socket even with HMR disabled. Check its traffic too.
    if (url.pathname==='/' && /^\?token=[\w-]+$/.test(url.search)) {
      ws.on('framesent',f=>{if (f.payload!=='{"type":"ping"}') violations.push('development request')})
      ws.on('framereceived',f=>{if (f.payload!=='{"type":"connected"}') violations.push('development response')})
      return
    }
    if (!/^\/pair\/[a-f0-9]{64}$/.test(url.pathname) || url.search) violations.push('unexpected room')
    function inspect(payload:string|Buffer, sent:boolean) {
      if (payload==='ready' && !sent) return
      try {
        if (typeof payload!=='string' || payload.includes(canary)) throw Error()
        const frame = JSON.parse(payload)
        if (!Array.isArray(frame) || frame.length!==3) throw Error()
        const [type,sdp,mac] = frame
        if (!['offer','answer'].includes(type) || typeof sdp!=='string' ||
            !sdp.startsWith('v=0') || !sdp.includes('m=application') ||
            /typ relay|m=(audio|video)/i.test(sdp) || typeof mac!=='string' || !/^[a-f0-9]{64}$/.test(mac)) throw Error()
        if (sent && type==='offer') offers++
        if (sent && type==='answer') answers++
      } catch { violations.push('non-setup socket frame') }
    }
    ws.on('framesent',f=>inspect(f.payload,true))
    ws.on('framereceived',f=>inspect(f.payload,false))
  })
  await page.goto(origin+'/sync.html')
  await page.click('#syncStart')
  return () => ({offers,answers})
}

async function readView(page:Page, count:number) {
  await page.waitForFunction(n => {
    const text = document.querySelector('#syncView')?.textContent
    return text && JSON.parse(text).records.length===n
  },count)
  return JSON.parse(await page.locator('#syncView').innerText())
}

async function checkPrivateStorage(page:Page) {
  const leaked = await page.evaluate(async marker => {
    if (JSON.stringify([localStorage,sessionStorage,location.href]).includes(marker)) return true
    for (const key of await caches.keys()) {
      const cache = await caches.open(key)
      for (const req of await cache.keys()) {
        if (req.url.includes(marker) || (await (await cache.match(req))?.text())?.includes(marker)) return true
      }
    }
    for (const {name} of await indexedDB.databases()) {
      if (!name) continue
      const db = await new Promise<IDBDatabase>((ok,fail) => {
        const open = indexedDB.open(name)
        open.onsuccess = () => ok(open.result)
        open.onerror = () => fail(open.error)
      })
      try {
        for (const store of db.objectStoreNames) {
          const rows = await new Promise<unknown[]>((ok,fail) => {
            const read = db.transaction(store).objectStore(store).getAll()
            read.onsuccess = () => ok(read.result)
            read.onerror = () => fail(read.error)
          })
          if (JSON.stringify(rows).includes(marker)) return true
        }
      } finally { db.close() }
    }
    return false
  },canary)
  expect(leaked).toBe(false)
}

async function withPeers(run:(a:Page,b:Page,origin:string)=>Promise<void>) {
  const server = await createServer({configFile:'vite.harness.config.ts',cacheDir:resolve('node_modules/.vite-sync-test'),
    server:{host:'localhost',port:0,hmr:false},logLevel:'silent'})
  const browser = await chromium.launch({executablePath:process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    downloadsPath:resolve('node_modules/.vite-sync-test/downloads'),
    headless:true,args:['--disable-background-networking','--disable-sync']})
  try {
    await server.listen()
    const address = server.httpServer?.address()
    if (!address || typeof address==='string') throw Error('Missing server')
    const origin = 'http://localhost:'+address.port
    await run(await browser.newPage(),await browser.newPage(),origin)
  } finally {
    await browser.close()
    await server.close()
  }
}

test('scan once, approve, read without a model, resume 20 times and exchange a file when blocked',async () => {
  await withPeers(async(a,b,origin)=>{
    const violations:string[] = []
    const traces = await Promise.all([a,b].map(page=>observe(page,origin,violations)))
    const connected = (n:number) => Promise.all([a,b].map(page => page.waitForFunction(
      count=>Number(document.querySelector('#syncCount')?.textContent)===count,n)))
    await a.click('#syncSeed')
    const first = await readView(a,1)
    expect(first.dashboard.spending).toBeGreaterThan(0)
    expect(first.plan.currency).toBe('SGD')
    expect(JSON.stringify(first).includes(canary)).toBe(true)
    await a.click('#syncInvite')
    const qr = await a.locator('#syncQR').screenshot()
    await b.setInputFiles('#syncScan',{name:'pair.png',mimeType:'image/png',buffer:qr})
    for (const page of [a,b]) await page.locator('#syncCode').filter({hasText:/\S/}).waitFor()
    const code = await a.locator('#syncCode').innerText()
    expect(code.length>=6 && code===await b.locator('#syncCode').innerText()).toBe(true)
    await a.click('#syncApprove')
    expect((await b.locator('#syncReview').innerText()).includes(canary)).toBe(false)
    await b.click('#syncApprove')
    await connected(1)
    await b.locator('#syncReview').filter({hasText:canary}).waitFor()
    expect((await b.locator('#syncView').innerText()).includes(canary)).toBe(false)
    await b.click('#syncApply')
    expect(JSON.stringify(await readView(b,1))===JSON.stringify(first)).toBe(true)
    expect(await b.locator('#syncNotice').textContent()).not.toMatch(/install/i)
    await b.click('#syncAI')
    await b.locator('#syncNotice').filter({hasText:/install/i}).waitFor()

    const paths = await Promise.all([a,b].map(selectedPath))
    const milliseconds:number[] = []
    for (let i=1;i<=20;i++) {
      const start = performance.now()
      await a.click('#syncDrop')
      await connected(i+1)
      milliseconds.push(Math.round((performance.now()-start)*10)/10)
      paths.push(...await Promise.all([a,b].map(selectedPath)))
    }
    const p95 = [...milliseconds].sort((x,y)=>x-y)[18]!
    const candidateTypes = [...new Set(paths.flat())]
    console.log(JSON.stringify({chrome:a.context().browser()?.version(),reconnects:milliseconds.length,milliseconds,p95,candidateTypes}))
    expect(candidateTypes.every(type=>['host','srflx','prflx'].includes(type))).toBe(true)
    expect(p95).toBeLessThan(10_000)
    for (const key of ['offers','answers'] as const) {
      expect(traces.reduce((total,trace)=>total+trace()[key],0)).toBeGreaterThanOrEqual(21)
    }
    // Keep signalling reachable but close new peers during negotiation, before DTLS can complete.
    await Promise.all([a,b].map(page=>page.evaluate(()=>{ window.peerAudit.block=true })))
    await a.click('#syncDrop')
    await Promise.any([a,b].map(page=>page.waitForFunction(()=>window.peerAudit.blocked>0)))
    await a.locator('#syncStatus').filter({hasText:/encrypted file/i}).waitFor({timeout:30_000})
    await a.click('#syncEdit')
    const second = await readView(a,2)
    const ready = a.waitForEvent('download')
    await a.click('#syncExport')
    const download = await ready
    const chunks:Buffer[] = []
    for await (const chunk of await download.createReadStream()) chunks.push(chunk)
    const file = Buffer.concat(chunks)
    expect(file.length).toBeGreaterThan(40)
    expect(file.includes(canary)).toBe(false)
    await b.setInputFiles('#syncImport',{name:download.suggestedFilename(),mimeType:'application/octet-stream',buffer:file})
    await b.locator('#syncApply').waitFor()
    expect(JSON.stringify(await readView(b,1))===JSON.stringify(first)).toBe(true)
    await b.click('#syncApply')
    expect(JSON.stringify(await readView(b,2))===JSON.stringify(second)).toBe(true)
    for (const page of [a,b]) {
      expect(await page.evaluate(()=>window.peerAudit.unsafe)).toBe(false)
      expect(await page.locator('#syncCount').innerText()).toBe('21')
    }
    await Promise.all([a,b].map(checkPrivateStorage))
    expect(violations).toEqual([])
  })
},270_000)

test('expired QR, changed identity and revoked credential receive zero data frames',async () => {
  await withPeers(async(a,b,origin)=>{
    const violations:string[] = []
    const peers=[a,b]
    await Promise.all(peers.map(async page=>{
      await page.addInitScript(()=>{
        window.wireAudit={skew:0,tamper:false,changed:0,frames:[],hello:0}
        const audit=window.wireAudit
        const now=Date.now
        Date.now=()=>now()+audit.skew
        const send=RTCDataChannel.prototype.send
        const channels=new WeakMap<RTCDataChannel,number>()
        RTCDataChannel.prototype.send=function(this:RTCDataChannel,frame:unknown){
          if(!channels.has(this)) channels.set(this,audit.frames.push(0)-1)
          // Count all outbound frames except the three handshake messages, before encryption by DTLS.
          if(typeof frame==='string' && frame.startsWith('["hello",')){
            audit.hello++
            if(audit.tamper){
              const hello=JSON.parse(frame)
              hello[1]='42'.repeat(32)
              frame=JSON.stringify(hello)
              audit.changed++
            }
          } else if(typeof frame!=='string' || !/^\["(?:proof"|approved")/.test(frame)){
            const channel=channels.get(this)!
            audit.frames[channel]=audit.frames[channel]!+1
          }
          Reflect.apply(send,this,[frame])
        }
      })
      await observe(page,origin,violations)
    }))
    const frames=()=>Promise.all(peers.map(p=>p.evaluate(()=>window.wireAudit.frames)))
    const showQR=async()=>{
      await a.click('#syncInvite')
      return {name:'pair.png',mimeType:'image/png',buffer:await a.locator('#syncQR').screenshot()}
    }
    await a.click('#syncSeed')
    await readView(a,1)
    const qr=await showQR()
    await b.evaluate(()=>{window.wireAudit.skew=121_000})
    await b.setInputFiles('#syncScan',qr)
    await b.locator('#syncStatus').filter({hasText:/expired/i}).waitFor()
    expect(await frames()).toEqual([[],[]])
    expect(await b.evaluate(()=>window.wireAudit.hello)).toBe(0)

    await b.evaluate(()=>{window.wireAudit.skew=0})
    await b.setInputFiles('#syncScan',qr)
    for(const page of peers) await page.locator('#syncCode').filter({hasText:/\S/}).waitFor()
    expect(await a.locator('#syncCode').innerText()===await b.locator('#syncCode').innerText()).toBe(true)
    await Promise.all(peers.map(p=>p.click('#syncApprove')))
    await b.click('#syncApply')
    await readView(b,1)
    await a.locator('#syncStatus').filter({hasText:/durable receipt/i}).waitFor()
    expect((await frames()).every(row=>row.length===1 && row[0]!>0)).toBe(true)

    await b.evaluate(()=>{window.wireAudit.tamper=true})
    await a.click('#syncDrop')
    await b.waitForFunction(()=>window.wireAudit.changed>0)
    await b.waitForFunction(()=>window.peerAudit.last?.signalingState==='closed')
    for(const row of await frames()) expect(row.slice(1)).toEqual([0])
    expect(await a.locator('#syncCount').innerText()).toBe('1')

    await b.evaluate(()=>{window.wireAudit.tamper=false})
    for(const page of peers){
      await page.waitForFunction(()=>document.querySelector('#syncCount')?.textContent==='2')
      await page.locator('#syncStatus').filter({hasText:/durable receipt/i}).waitFor()
    }
    await a.click('#revoke')
    await a.waitForFunction(()=>document.querySelector('#peers option:disabled')?.textContent?.includes('revoked'))
    const before=await frames()
    const hellos=await b.evaluate(()=>window.wireAudit.hello)
    await a.click('#syncEdit')
    await readView(a,2)
    // The disconnected peer can still scan a fresh invite, but its old key cannot be trusted again.
    await b.setInputFiles('#syncScan',await showQR())
    await b.waitForFunction(n=>window.wireAudit.hello>n,hellos)
    await a.waitForFunction(()=>window.peerAudit.last?.signalingState==='closed')
    for(const [i,row] of (await frames()).entries()) expect(row).toEqual([...before[i]!,0])
    expect(await a.locator('#syncCount').innerText()).toBe('2')
    expect(await b.locator('#syncReview').textContent()).toBe('')
    await readView(b,1)
    expect(violations).toEqual([])
  })
})

test('unlocking after restart resumes pending edits without scanning again',async()=>{
  await withPeers(async(a,b,origin)=>{
    const violations:string[]=[]
    await Promise.all([a,b].map(page=>observe(page,origin,violations)))
    await a.click('#syncInvite')
    await b.setInputFiles('#syncScan',{name:'pair.png',mimeType:'image/png',buffer:await a.locator('#syncQR').screenshot()})
    for(const page of [a,b]) await page.locator('#syncCode').filter({hasText:/\S/}).waitFor()
    await Promise.all([a,b].map(page=>page.click('#syncApprove')))
    for(const page of [a,b]) await page.locator('#syncStatus').filter({hasText:/durable receipt/}).waitFor()
    await b.click('#lock')
    await b.locator('#syncStart').waitFor()
    await a.click('#syncSeed')
    await readView(a,1)
    expect(await b.locator('#syncView').textContent()).toBe('')
    await b.click('#syncStart')
    await b.locator('#syncReview').filter({hasText:canary}).waitFor()
    await b.click('#syncApply')
    await readView(b,1)
    await a.click('#syncEdit')
    await readView(a,2)
    await b.locator('#syncApply').waitFor()
    await readView(b,1)
    await b.click('#syncApply')
    await readView(b,2)
    expect(violations).toEqual([])
  })
})

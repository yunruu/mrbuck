import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,existsSync,readFileSync,rmSync} from 'node:fs'
import {start} from '../server.mjs'
import {local} from '../prepare.mjs'

const chrome=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(check,ms=30000) {
  const end=Date.now()+ms
  while(Date.now()<end) {
    if(await check())return
    await sleep(200)
  }
  throw Error('Timed out waiting for browser')
}
test('isolated Chromium platform probes',{skip:!existsSync(chrome)||!existsSync(local+'/manifest.sha256')},async t=>{
  const server=await start(0)
  const origin='http://127.0.0.1:'+server.address().port
  const profile=mkdtempSync(local+'/profile-')
  const proc=spawn(chrome,['--headless','--no-first-run','--disable-background-networking','--disable-sync',
    '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'})
  t.after(async()=>{
    server.close()
    if(proc.exitCode===null && !proc.signalCode){proc.kill();await once(proc,'exit')}
    rmSync(profile,{recursive:true,force:true,maxRetries:3})
  })
  const portFile=profile+'/DevToolsActivePort'
  await until(()=>existsSync(portFile))
  const port=readFileSync(portFile,'utf8').split('\n')[0]
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
  const ws=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl)
  await once(ws,'open')
  let id=0
  const pending=new Map(),requests=[],violations=[]
  const canary=/synthetic-record|synthetic-backup|MRBUCK SYNTHETIC 123|Kopi stall/i
  const allowed=new Set(['/','/manifest.webmanifest','/icon.svg','/sw.mjs','/app.mts','/model-store.mts',
    '/inference.worker.mts','/inference.mts','/contracts.mjs','/fixtures.mjs','/probes.mts','/pairing.mts',
    '/install.mts','/evidence.mts','/scoring.mts','/manifest.json','/synthetic.pdf',
    ...JSON.parse(readFileSync(local+'/manifest.json')).assets.map(a=>a.url)])
  const permitted=url=>url.startsWith(origin+'/') && (allowed.has(url.slice(origin.length)) ||
    /^\/parts\/[a-f0-9]{64}$/.test(url.slice(origin.length)))
  ws.onmessage=e=>{
    const msg=JSON.parse(e.data)
    if(msg.method==='Target.attachedToTarget'){
      const sid=msg.params.sessionId
      Promise.all([call('Network.enable',{},sid),call('Runtime.enable',{},sid)])
        .finally(()=>call('Runtime.runIfWaitingForDebugger',{},sid)).catch(()=>violations.push('target setup failed'))
    }
    if(msg.method==='Network.requestWillBeSent'){
      const r=msg.params.request
      requests.push(r.url)
      if(r.method!=='GET'||!permitted(r.url)||canary.test(JSON.stringify(r)))violations.push('unexpected request')
    }
    if(msg.method==='Runtime.consoleAPICalled' && canary.test(JSON.stringify(msg.params)))violations.push('console leak')
    if(msg.method==='Runtime.exceptionThrown')console.error(msg.params.exceptionDetails.exception?.description)
    pending.get(msg.id)?.(msg)
    pending.delete(msg.id)
  }
  function call(method,params={},sessionId) {
    return new Promise((resolve,reject)=>{
      pending.set(++id,m=>m.error?reject(Error(m.error.message)):resolve(m.result))
      ws.send(JSON.stringify({id,method,params,sessionId}))
    })
  }
  async function evaluate(expression) {
    const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  const elem=id=>'document.getElementById('+JSON.stringify(id)+')'
  const click=id=>evaluate(elem(id)+'.click()')
  const read=id=>evaluate(elem(id)+'.textContent')
  const results=()=>evaluate(elem('results')+'.value')
  const ready=()=>until(async()=>await read('size').catch(()=>''))
  await call('Runtime.enable')
  await call('Network.enable')
  await call('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:false,flatten:true})
  await call('Page.navigate',{url:origin+'/'})
  await ready().catch(async e=>{console.log(await read("offline"));throw e})
  console.log(await results())
  for(const mode of ['correct','retry','cancel']){
    await click(mode)
    await until(async()=> (await read('probe')).startsWith(mode))
    assert.equal(await read('probe'),mode+(mode==='cancel'?' cancelled':' verified'))
  }
  await evaluate(elem('peer')+'.value="test"')
  await click('close')
  assert.equal(await evaluate(elem('peer')+'.value'),'')
  console.log('WebGPU adapter available',await evaluate('navigator.gpu?.requestAdapter().then(Boolean) ?? false'))
  const echo=await evaluate(`(async()=>{
    const {createPairing}=await import('/pairing.mts')
    const events=[]
    const a=createPairing(s=>events.push(s)),b=createPairing(s=>events.push(s))
    try{
      await a.accept(await b.answer(await a.offer()))
      for(let n=0;n<100 && events.length<2;n++)await new Promise(resolve=>setTimeout(resolve,100))
      return events
    }finally{a.cancel();b.cancel()}
  })()`)
  console.log('Same browser echo',echo)
  assert.ok(echo.some(s=>s.startsWith('Direct echo verified')))
  assert.ok(echo.some(s=>s.startsWith('Direct echo confirmed')))
  await click('persist')
  await until(async()=> (await read('probe')).startsWith('Persistence'))
  console.log(await read('probe'))
  await click('seed')
  await until(async()=>await read('record')==='Seeded')
  await evaluate(elem('backend')+'.value="wasm";'+elem('backend')+'.dispatchEvent(new Event("change"))')
  const idle=()=>until(async()=>!await evaluate(elem('install')+'.disabled'),950000)
  for(const fault of ['corrupt','quota']){
    await click(fault)
    await click('install')
    await idle()
    assert.match(await read('status'),fault==='quota'?/Storage full/:/Damaged/)
  }
  const interrupted=await read('size')
  const before=requests.filter(u=>u.includes('/parts/')).length
  await call('Page.reload')
  await sleep(800)
  await ready().catch(async e=>{console.log(await read("offline"));throw e})
  assert.equal(await read('size'),interrupted)
  assert.equal(requests.filter(u=>u.includes('/parts/')).length,before)
  if(!process.env.RECOVERY)await click('clear')
  if(!process.env.RECOVERY)await until(async()=> (await results()).includes('"operation":"clear"'))
  await evaluate(elem('backend')+'.value="wasm";'+elem('backend')+'.dispatchEvent(new Event("change"))')
  const installed=[]
  if(process.env.RECOVERY){
    await evaluate(elem('backend')+'.dispatchEvent(new Event("change"))')
    await click('install')
    await idle()
    console.log('Resume',await results(),await read('detail'))
    assert.equal(await read('status'),'Local test passed')
    installed.push('q4f16')
    await evaluate(elem('backend')+'.value="webgpu";'+elem('backend')+'.dispatchEvent(new Event("change"))')
    await until(async()=> (await read('size')).includes('Setup needed'))
    assert.ok(await evaluate(elem('run')+'.disabled'))
    await evaluate(elem('backend')+'.value="wasm";'+elem('backend')+'.dispatchEvent(new Event("change"))')
    await until(async()=> (await read('size')).includes('Verified'))
  }
  if(process.env.BENCH) {
    if(process.env.BACKEND==="webgpu")await evaluate(elem("backend")+'.value="webgpu";'+elem("backend")+'.dispatchEvent(new Event("change"))')
    for(const variant of process.env.BENCH.split(',')){
      assert.ok(['q4f16','q8'].includes(variant))
      await evaluate(elem('variant')+'.value="'+variant+'";'+elem('variant')+'.dispatchEvent(new Event("change"))')
      await click('install')
      await idle()
      console.log(variant,await read('status'),await read('detail'),(await results()).split('\n').filter(s=>s.includes(variant)))
      if(await read('status')==='Local test passed'){
        installed.push(variant)
        await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
        await click('run')
        await idle()
        console.log(variant,await read('status'),await read('detail'),(await results()).split('\n').filter(s=>s.includes(variant)))
        await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1})
        assert.match(await read('status'),/Five batches/)
      }
    }
  }
  if(process.env.BENCH)assert.ok(installed.length,'No variant passed installation')
  assert.ok(requests.every(u=>u.startsWith(origin+'/')&&!u.includes('synthetic-record')))
  const keys=await evaluate('caches.keys().then(async ks=>(await (await caches.open(ks[0])).keys()).map(r=>r.url))')
  assert.ok(keys.length>10 && !keys.some(k=>k.includes('/parts/')))
  await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
  await call('Page.reload')
  await sleep(800)
  await ready().catch(async e=>{console.log(await read("offline"));throw e})
  if(installed.length){
    const v=installed[0]
    await evaluate(elem('variant')+'.value="'+v+'";'+elem('variant')+'.dispatchEvent(new Event("change"))')
    await until(async()=> (await read('size')).includes('Verified'))
    if(process.env.RECOVERY){
      const count=requests.filter(u=>u.includes('/parts/')).length
      await click('install')
      await idle()
      assert.equal(await read('status'),'Local test passed')
      assert.equal(requests.filter(u=>u.includes('/parts/')).length,count)
    }
    await click('loss')
    await until(async()=>!await evaluate(elem('repair')+'.hidden'))
  }
  await click('read')
  await until(async()=>await read('record')==='synthetic-record')
  assert.equal(await evaluate("import('/model-store.mts').then(async m=>(await m.controls(await m.openStore('controls')).read()).backup.length)"),16)
  if(process.env.RECOVERY){
    await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1})
    await click('fix')
    await idle()
    console.log('Repair',await results(),await read('detail'))
    assert.equal(await read('status'),'Local test passed')
    assert.ok(await evaluate(elem('repair')+'.hidden'))
  }
  const cached=await evaluate('caches.keys().then(async ks=>Promise.all(ks.map(async k=>(await (await caches.open(k)).keys()).map(r=>r.url))))')
  assert.ok(cached.flat().every(u=>permitted(u)&&!u.includes('/parts/')))
  assert.deepEqual(violations,[])
  console.log('Offline shell, synthetic control, PDF, persistence, quota and corruption probes passed')
  ws.close()
})

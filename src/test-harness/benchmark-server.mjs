// Serve only a synthetic calculator. No Vite development routes, storage or vault.
import { build } from 'vite'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
const [bundle] = await build({configFile:false,logLevel:'silent',build:{write:false,
  lib:{entry:'src/test-harness/goal-benchmark.ts',name:'Goals',formats:['iife']}}})
const page = `<!doctype html><meta name="viewport" content="width=device-width">
<title>MrBuck goal check</title><h1>20 synthetic goals</h1>
<button onclick="result.textContent=JSON.stringify(Goals.benchmark(),null,2)">Run 200 updates</button>
<pre id="result"></pre><script>${bundle.output[0].code}</script>`
const lan = process.argv.includes('--lan')
createServer((req,res) => {
  if (req.method !== 'GET' || req.url !== '/') return res.writeHead(404).end()
  res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'none'"}).end(page)
}).listen(4175,lan ? '0.0.0.0':'127.0.0.1',() => {
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (address.family === 'IPv4' && (lan || address.internal)) console.log('http://'+address.address+':4175/')
  }
})

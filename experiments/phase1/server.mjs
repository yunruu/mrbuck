import http from 'node:http'
import https from 'node:https'
import { createReadStream, readFileSync, existsSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { root, local, runtime, hash } from './prepare.mjs'
import { validate } from './contracts.mjs'

const types = {html:'text/html',js:'text/javascript',mts:'text/javascript',mjs:'text/javascript',
  json:'application/json',webmanifest:'application/manifest+json',wasm:'application/wasm',
  svg:'image/svg+xml',pdf:'application/pdf'}
const shell = ['index.html','app.mts','contracts.mjs','fixtures.mjs','install.mts','model-store.mts',
  'scoring.mts','inference.mts','inference.worker.mts','pairing.mts','probes.mts','evidence.mts',
  'sw.mjs','icon.svg','manifest.webmanifest','synthetic.pdf']
export async function start(port=4173, lan=false) {
  const routes = new Map(shell.map(name=>['/'+name,{file:root+'/'+name}]))
  for (const [url,path] of Object.entries(runtime)) routes.set(url,{file:root+'/../../node_modules/'+path})
  let anchor = ''
  if (existsSync(local+'/manifest.sha256')) {
    const file = local+'/manifest.json'
    anchor = readFileSync(local+'/manifest.sha256','utf8')
    const bytes = readFileSync(file)
    if (hash(bytes)!==anchor) throw Error('Rebuild local assets')
    const manifest = validate(JSON.parse(bytes))
    routes.set('/manifest.json',{file})
    for (const asset of manifest.files) for (const {hash,offset,size} of asset.parts)
      routes.set('/parts/'+hash,{file:local+'/'+asset.path,range:{start:offset,end:offset+size-1}})
  }
  const host = process.env.LAB_HOST
  if(lan && !host?.match(/^[a-z0-9.-]+$/i)) throw Error('Set LAB_HOST to the certificate hostname')
  const server = lan ? https.createServer({key:readFileSync(local+'/key.pem'),cert:readFileSync(local+'/cert.pem')}) : http.createServer()
  server.on('request',(req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cache-Control','no-store')
    const url = req.url==='/'?'/index.html':req.url
    const route = routes.get(url)
    if (req.method!=='GET' || !route || !existsSync(route.file) ||
      (lan ? req.headers.host!==host+':'+port : !/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host||''))) {
      res.writeHead(404).end()
      return
    }
    res.setHeader('Content-Type',types[url.split('.').pop()]||'application/octet-stream')
    if (url.endsWith('.mts')) {
      res.end(stripTypeScriptTypes(readFileSync(route.file,'utf8')).replaceAll('__MANIFEST_HASH__',anchor))
    } else if (url==='/sw.mjs') {
      res.end(readFileSync(route.file,'utf8').replace('__MANIFEST_HASH__',anchor))
    } else createReadStream(route.file,route.range).on('error',()=>res.destroy()).pipe(res)
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,lan?'0.0.0.0':'127.0.0.1',resolve))
  return server
}
if (import.meta.main) {
  const lan = process.argv.includes('--lan')
  await start(4173,lan)
  console.log(lan?'HTTPS on port 4173. Use your certificate hostname.':'http://127.0.0.1:4173')
}

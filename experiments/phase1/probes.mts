export async function measureStorage(s=navigator.storage) {
  const {usage,quota} = await s.estimate()
  return {usage,quota,availableEstimate:usage===undefined||quota===undefined?null:quota-usage,
    persisted:await s.persisted?.()??null}
}
export const requestPersistence = (s=navigator.storage)=>s.persist?.()??Promise.resolve(null)

export async function decode(mode:'retry'|'cancel'|'correct') {
  const source = '/pdf.mjs'
  const pdf = await import(source)
  pdf.GlobalWorkerOptions.workerSrc='/pdf.worker.mjs'
  const bytes = new Uint8Array(await (await fetch('/synthetic.pdf')).arrayBuffer())
  if(bytes.length>65536) throw Error('Unexpected PDF size')
  const task = pdf.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true})
  let requests = 0
  task.onPassword = (reply:(value:string|Error)=>void)=>{
    requests++
    if (mode==='cancel' || requests>2) reply(new Error('Cancelled'))
    else reply(mode==='retry' && requests===1?'wrong':'demo')
  }
  try {
    const pdfDoc = await task.promise
    const page = await pdfDoc.getPage(1)
    const text = (await page.getTextContent()).items.map((item:{str:string})=>item.str).join('')
    if (!text.includes('MRBUCK SYNTHETIC 123') || requests!==(mode==='retry'?2:1))
      throw Error('Unexpected protected document result')
    return 'verified'
  } catch(e) {
    if(mode==='cancel' && requests===1) return 'cancelled'
    throw e
  } finally { await task.destroy() }
}

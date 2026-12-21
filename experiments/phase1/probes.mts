import { bounded } from "./contracts.mjs"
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
  const bytes = await bounded(await fetch("/synthetic.pdf"),65536)
  const task = pdf.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true})
  let timer:number | undefined
  const timeout = new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>reject(Error("PDF timeout")),15000)})
  let requests = 0
  task.onPassword = (reply:(value:string|Error)=>void)=>{
    requests++
    if (mode==='cancel' || requests>2) reply(new Error('Cancelled'))
    else reply(mode==='retry' && requests===1?'wrong':'demo')
  }
  try {
    const pdfDoc = await Promise.race([task.promise,timeout])
    const page = await Promise.race([pdfDoc.getPage(1),timeout])
    const text = (await Promise.race([page.getTextContent(),timeout])).items.map((item:{str:string})=>item.str).join('')
    if (!text.includes('MRBUCK SYNTHETIC 123') || requests!==(mode==='retry'?2:1))
      throw Error('Unexpected protected document result')
    return 'verified'
  } catch(e) {
    if(mode==='cancel' && requests===1) return 'cancelled'
    throw e
  } finally { clearTimeout(timer); await task.destroy() }
}

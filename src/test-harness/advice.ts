import type { Request } from '../domain/advice.ts'
import { infer } from '../adapters/intelligence/session.ts'

function selected() {
  return ['aiConfig','aiWeights'].flatMap(id=>{
    const input=document.getElementById(id) as HTMLInputElement|null
    return Array.from(input?.files ?? [])
  })
}

/** Own only ephemeral results. Replace or abort the control on any draft change. */
export function assistance(lifetime:AbortSignal) {
  let job:AbortController|undefined
  let panel:HTMLElement|undefined
  function reset() {
    job?.abort()
    job=undefined
    panel?.remove()
    panel=undefined
  }
  lifetime.addEventListener('abort',reset,{once:true})
  function offer(parent:HTMLElement,title:string,requests:Request[],show:(ids:(string|null)[],output:HTMLElement)=>void) {
    reset()
    if (lifetime.aborted || !requests.length) return
    const box=document.createElement('div')
    panel=box
    const start=document.createElement('button')
    const cancel=document.createElement('button')
    const status=document.createElement('p')
    const output=document.createElement('div')
    status.setAttribute('role','status')
    start.textContent=title
    cancel.textContent='Cancel AI'
    cancel.hidden=true
    cancel.onclick=()=>job?.abort()
    start.onclick=async()=>{
      if (lifetime.aborted || panel!==box || job) return
      const control=new AbortController()
      job=control
      start.disabled=true
      cancel.hidden=false
      output.replaceChildren()
      try {
        const batches=Array.from({length:Math.ceil(requests.length/20)},(_,i)=>requests.slice(i*20,i*20+20))
        const run=await infer(selected(),batches,control.signal,text=>{status.textContent=text})
        if (control.signal.aborted || panel!==box) return
        const answers=run.results.flatMap(b=>b.answers)
        status.textContent=answers.some(Boolean) ? 'Local suggestions only. No changes saved.' :
          'No reliable suggestion. Continue manually.'
        show(answers,output)
      } catch (error) {
        status.textContent=control.signal.aborted ? 'Cancelled. Continue manually.' :
          (error as Error).message==='Invalid or busy local session'
            ? 'Another local suggestion is already running. Wait or cancel it first.'
            : 'Local AI unavailable. Check WebGPU and the six model files or continue manually.'
      } finally {
        if (job===control) job=undefined
        start.disabled=false
        cancel.hidden=true
      }
    }
    box.append(start,cancel,status,output)
    parent.append(box)
  }
  return {reset,offer}
}

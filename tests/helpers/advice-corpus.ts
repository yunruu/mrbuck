import { Ledger, type Change } from '../../src/domain/ledger.ts'
import { categoryRequest, type Request } from '../../src/domain/advice.ts'

// Synthetic labelled holdout. Descriptors are source evidence, labels are never part of the prompt.
const groups = [
  ['Dining','5812','Noodle House','Kopi Stall','Cafe','Bakery','Sushi Bar','Bistro','Hawker Lunch','Pizza','Restaurant','Burger Grill'],
  ['Transport','4121','MRT Fare','Taxi','City Bus','Rail Ticket','Airport Shuttle','Ride Hailing','Bus Fare','Cab','Train Pass','Ferry'],
  ['Groceries','5411','Supermarket','Fresh Produce','Wet Market','Grocery Store','Vegetable Market','Fruit Market','Food Mart','Organic Grocer','Fresh Market','Farm Produce'],
  ['Utilities','4900','Water Bill','Electricity Bill','Broadband Bill','Phone Bill','Gas Supply','Power Bill','Gas Bill','Sewerage Bill','Electricity Supply','Water Supply'],
  ['Health','8011','Medical Clinic','Dental Clinic','Pharmacy','Hospital','Optician','Family Doctor','Physiotherapy','Health Screening','Dentist','Eye Clinic'],
  ['Shopping','5651','Shoe Store','Clothing Store','Toy Store','Fashion Boutique','Furniture Store','Apparel','Bookstore','Electronics Store','Department Store','Sportswear'],
] as const

export function corpus() {
  const categories=groups.map(([name],i)=>({id:'c'+i,name}))
  const rules:Change[]=categories.flatMap<Change>((c,i)=>[
    {type:'category',...c},{type:'rule',id:'r'+i,category:c.id,match:{mcc:groups[i]![1]}},
  ])
  const ledger=new Ledger(rules)
  const examples=groups.flatMap(([name,mcc,...descriptors],i)=>descriptors.flatMap((word,j)=>
    ['Orchid','Banyan','Marina','Jade','Cove'].map((prefix,k)=>{
      const merchant=prefix+' '+word
      const signals=k===0 ? {merchant,mcc} : {merchant}
      const deterministic=ledger.suggest(signals)
      return {name,merchant,expected:categories[i]!.id,rule:deterministic.category,
        request:deterministic.reason==='review' ? categoryRequest(merchant,categories) : null}
    })))
  return {categories,examples}
}

export function score(answers:(string|null)[]) {
  const {categories,examples}=corpus()
  const unknown=examples.filter(e=>!e.rule)
  if (answers.length!==unknown.length) throw new Error('Missing predictions')
  const counts=categories.map(c=>({name:c.name,correct:0,wrong:0,abstain:0,falsePositive:0}))
  unknown.forEach((row,i)=>{
    const counter=counts.find(c=>c.name===row.name)!
    const value=answers[i]
    if (value===null) counter.abstain++
    else if (value===row.expected) counter.correct++
    else {
      counter.wrong++
      counts[categories.findIndex(c=>c.id===value)]!.falsePositive++
    }
  })
  const suggested=answers.filter(Boolean).length
  const correct=counts.reduce((v,c)=>v+c.correct,0)
  return {total:examples.length,rules:examples.filter(e=>e.rule===e.expected).length,
    unresolved:unknown.length,correct,suggested,abstained:unknown.length-suggested,
    precision:correct/Math.max(1,suggested),coverage:suggested/unknown.length,counts}
}
export function batches(input:Request[]) {
  return Array.from({length:Math.ceil(input.length/20)},(_,i)=>input.slice(i*20,i*20+20))
}

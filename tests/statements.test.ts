import { expect, test } from 'vitest'
import { Ledger } from '../src/domain/ledger.ts'
import { preview } from '../src/domain/ingestion/review.ts'
import { csv } from '../src/adapters/statements/tabular.ts'
import { extract, detect } from '../src/domain/ingestion/layouts.ts'

const headers = {
  DBS: ['Transaction Date,Reference,Debit Amount,Credit Amount,Currency','Posting Date,Description,Amount,Currency'],
  POSB: ['Transaction Date,Reference,Debit Amount,Credit Amount,Currency','Posting Date,Description,Amount,Currency'],
  OCBC: ['Date,Description,Withdrawal,Deposit,Currency','Posting Date,Transaction Description,Amount,Currency'],
  UOB: ['Date,Transaction Details,Withdrawals,Deposits,Currency','Post Date,Transaction Details,Amount,Currency'],
}
for (const bank of ['DBS','POSB','OCBC','UOB'] as const) {
  for (const card of [false,true]) for (const month of ['01','02']) {
    test(`${bank} ${card ? 'card':'deposit'} 2026-${month}`, () => {
      const rows = [[bank],headers[bank][Number(card)]!.split(','),
        ['15/'+month+'/2026','Tea',...(card ? ['80.02'] : ['80.02','']),'SGD'],
        ['16/'+month+'/2026','Cash',...(card ? ['50.00 CR'] : ['','50']),'SGD'],
        ['TOTAL','80.02','50.00']]
      expect(detect(rows)?.version).toContain(bank)
      const result = extract(rows)
      expect(result.rows.map(r => [r.posted,r.amount?.minor,r.issues])).toEqual([
        [`2026-${month}-15`,-8002,[]],[`2026-${month}-16`,5000,[]]])
      expect(result.controls).toEqual({debit:8002,credit:5000})
      const account = bank+(card ? '-card':'-deposit')
      const decoded = csv(new TextEncoder().encode(rows.map(line => line.join(',')).join('\n')))
      const approved = preview(new Ledger(),'2026-'+month,[{account,digest:'a'.repeat(64),rows:decoded}])
      expect(approved.ready).toBe(true)
      const committed = new Ledger(approved.changes)
      expect(committed.entries().map(r => [r.account,r.posted,r.amount.minor])).toEqual([
        [account,`2026-${month}-15`,-8002],[account,`2026-${month}-16`,5000]])
      expect(committed.totals()).toMatchObject({income:5000,spending:8002})
    })
  }
}

test('unknown columns, ambiguous evidence, exact money and original FX', () => {
  const rows = [['When','What','How much','Unit','Settlement'],
    ['01/02/2026','A','2.00','',''],['2026-02-02','B','-2.001','SGD',''],
    ['2026-02-03','C','-20.00','USD','-27.13'],['broken']]
  expect(detect(rows)).toBeUndefined()
  const mapping = { header:0, date:0, merchant:1, amount:2, currency:3, settled:4 }
  const result = extract(rows,mapping)
  expect(result.rows).toHaveLength(4)
  expect(result.rows[0]?.issues).toEqual(expect.arrayContaining(['date','sign','currency']))
  expect(result.rows[1]?.issues).toContain('amount')
  expect(result.rows[2]).toMatchObject({amount:{minor:-2000,currency:'USD'},settled:{minor:-2713},issues:[]})
  expect(result.rows[3]?.issues.length).toBeGreaterThan(0)
  expect(() => extract(rows,{...mapping,date:1})).toThrow()
  expect(() => extract([...rows,['TOTAL','1','bad']],mapping)).toThrow()
})

test('headerless mapping preserves first posting and cannot hide it as a header', () => {
  const grid = [['2026-01-15','Tea','-20','SGD'],['2026-01-16','Tea','-50','SGD']]
  const mapping = {header:-1,date:0,merchant:1,amount:2,currency:3}
  expect(extract(grid,mapping).rows.map(r => r.amount?.minor)).toEqual([-2000,-5000])
  expect(() => extract(grid,{...mapping,header:0})).toThrow()
})

test('preserves plural, colon and inline controls and blocks unrecognized summaries', () => {
  const table = [['DBS'],headers.DBS[1]!.split(','),['15/01/2026','Tea','70','SGD']]
  expect(extract([...table,['Total Debits:','99','',''],['Total Credits: 0.00']]).controls)
    .toEqual({debit:9900,credit:0})
  expect(() => extract([...table,['Total owed','99']])).toThrow()
})

import { expect, test } from 'vitest'
import { utils, write } from 'xlsx'
import { csv, workbook } from '../src/adapters/statements/tabular.ts'

const bytes = (s: string) => new TextEncoder().encode(s)
test('quoted UTF-8, explicit delimiters, invalid encoding and bad quotes', () => {
  expect(csv(bytes('\ufeffA;B\r\n"Tea; Cake";-1.01'))).toEqual([['A','B'],['Tea; Cake','-1.01']])
  for (const input of [bytes('a,b\n"bad,2'), bytes('a\0,b'), new Uint8Array([255])]) {
    expect(() => csv(input)).toThrow()
  }
})

function sheet(mode = '') {
  const book = utils.book_new()
  const table = utils.aoa_to_sheet([['Date','Shop','Debit'],[46023,'A',1.2]])
  table.A2.z = 'dd/mm/yyyy'
  if (mode === 'formula') table.C2.f = '2-1'
  if (mode === 'hidden') table['!rows'] = [{}, {hidden:true}]
  utils.book_append_sheet(book, table)
  if (mode === 'multiple') utils.book_append_sheet(book, table)
  return new Uint8Array(write(book,{ type:'array', bookType:'xlsx', compression:mode !== 'stored' }))
}
test('preserves Excel dates and rejects hidden, formula, multi-sheet and invalid inputs', async () => {
  expect((await workbook(sheet()))[1]).toEqual(['2026-01-01','A','1.2'])
  for (const mode of ['formula','hidden','multiple']) await expect(workbook(sheet(mode))).rejects.toThrow()
  await expect(workbook(bytes('not xlsx'))).rejects.toThrow()
  const altered = sheet()
  const directory = new DataView(altered.buffer).getUint32(altered.length-6,true)
  new DataView(altered.buffer).setUint32(directory+24, 100_000_000, true)
  await expect(workbook(altered)).rejects.toThrow()
  const corrupt = sheet('stored')
  const location = Buffer.from(corrupt).indexOf('<v>1.2</v>')
  expect(location).toBeGreaterThan(0)
  corrupt[location+3] = 57
  await expect(workbook(corrupt)).rejects.toThrow()
})

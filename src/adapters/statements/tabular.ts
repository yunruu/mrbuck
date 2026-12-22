import Papa from 'papaparse'
import { read, utils, SSF, type CellObject } from 'xlsx'

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Unsupported table')
}

export function bounded(rows: string[][]): string[][] {
  check(rows.length > 0 && rows.length <= 5000)
  let length = 0
  for (const row of rows) {
    check(row.length <= 64)
    for (const value of row) {
      length += value.length
      check(value.length <= 4096 && length <= 2_000_000 && !value.includes('\0'))
    }
  }
  return rows.filter(row => row.some(cell => cell.trim()))
}

export function csv(bytes: Uint8Array): string[][] {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  const parsed = Papa.parse<string[]>(text, {
    delimitersToGuess: [',',';','\t','|'], dynamicTyping: false, preview: 5001,
  })
  check(!parsed.errors.length && !parsed.meta.truncated)
  return bounded(parsed.data)
}

// Reject ZIP64, encrypted entries, inconsistent headers and large advertised expansion.
function checkArchive(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const word = (i: number) => view.getUint16(i, true)
  const size = (i: number) => view.getUint32(i, true)
  const end = bytes.length - 22
  check(size(0) === 0x04034b50 && size(end) === 0x06054b50 && word(end+10) <= 256)
  let offset = size(end+16)
  let expanded = 0
  let sheet = false
  for (let i = 0; i < word(end+10); i++) {
    const local = size(offset+42)
    check(size(offset) === 0x02014b50 && size(local) === 0x04034b50)
    check(!(word(offset+8) & 1) && [0,8].includes(word(offset+10)))
    expanded += size(offset+24)
    check(expanded <= 16*1024*1024 && size(local+22) <= size(offset+24))
    const name = new TextDecoder().decode(bytes.subarray(offset+46, offset+46+word(offset+28)))
    check(!/vbaProject|externalLinks|\.\.\//i.test(name))
    if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) sheet = true
    offset += 46 + word(offset+28) + word(offset+30) + word(offset+32)
  }
  check(sheet && offset === end)
}

function cellText(cell: CellObject | undefined, date1904: boolean): string {
  if (!cell) return ''
  check(!cell.f && !cell.F && cell.t !== 'e')
  if (cell.t === 'n' && cell.z && SSF.is_date(String(cell.z))) {
    const date = SSF.parse_date_code(cell.v as number, { date1904 })
    check(date && date.y > 1900)
    return [date.y, date.m, date.d].map(n => String(n).padStart(2,'0')).join('-')
  }
  return String(cell.v ?? '')
}

export function workbook(bytes: Uint8Array): string[][] {
  checkArchive(bytes)
  const book = read(bytes, { type:'array', cellFormula:true, cellNF:true, cellStyles:true,
    cellHTML:false, cellText:false, WTF:true, sheetStubs:true })
  const [name] = book.SheetNames
  check(name && book.SheetNames.length === 1 && !book.Workbook?.Sheets?.[0]?.Hidden)
  const table = book.Sheets[name]
  check(table?.['!ref'] && !table['!merges']?.length)
  check(!table['!rows']?.some(row => row?.hidden) && !table['!cols']?.some(col => col?.hidden))
  const { e } = utils.decode_range(table['!ref'])
  check(e.r < 5000 && e.c < 64)
  for (const address of Object.keys(table)) {
    if (address.startsWith('!')) continue
    const pos = utils.decode_cell(address)
    check(pos.r <= e.r && pos.c <= e.c)
  }
  return bounded(Array.from({length:e.r+1}, (_,r) => Array.from({length:e.c+1}, (_,c) =>
    cellText(table[utils.encode_cell({r,c})], !!book.Workbook?.WBProps?.date1904))))
}

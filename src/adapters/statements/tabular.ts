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

// SheetJS may accept corrupt members. Verify actual expansion and ZIP CRC before parsing.
const crcTable = Uint32Array.from({length:256}, (_,index) => {
  let value = index
  for (let i=0; i<8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
  return value
})

async function verifyMember(data:Uint8Array, method:number, expected:number, checksum:number) {
  const stream = new Blob([data.slice()]).stream()
  const reader = (method === 8 ? stream.pipeThrough(new DecompressionStream('deflate-raw')) : stream).getReader()
  let actual = 0
  let crc = -1
  try {
    while (true) {
      const {done,value} = await reader.read()
      if (done) break
      actual += value.length
      check(actual <= expected)
      for (const byte of value) crc = crcTable[(crc ^ byte) & 255]! ^ (crc >>> 8)
    }
    check(actual === expected && ((crc ^ -1) >>> 0) === checksum)
  } finally {
    await reader.cancel()
  }
}

async function checkArchive(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const word = (i: number) => view.getUint16(i, true)
  const size = (i: number) => view.getUint32(i, true)
  const end = bytes.length - 22
  check(size(0) === 0x04034b50 && size(end) === 0x06054b50 && word(end+10) <= 256)
  let offset = size(end+16)
  const names = new Set<string>()
  const directory = offset
  let expanded = 0
  let sheet = false
  for (let i = 0; i < word(end+10); i++) {
    const local = size(offset+42)
    check(size(offset) === 0x02014b50 && size(local) === 0x04034b50)
    const flags = word(offset+8)
    const method = word(offset+10)
    check(!(flags & 1) && [0,8].includes(method) && flags === word(local+6) && method === word(local+8))
    if (!(flags & 8)) check(size(local+14) === size(offset+16) && size(local+18) === size(offset+20)
      && size(local+22) === size(offset+24))
    expanded += size(offset+24)
    check(expanded <= 16*1024*1024 && size(local+22) <= size(offset+24))
    const name = new TextDecoder().decode(bytes.subarray(offset+46, offset+46+word(offset+28)))
    const start = local+30+word(local+26)+word(local+28)
    const stop = start+size(offset+20)
    check(stop <= directory && !names.has(name)
      && name === new TextDecoder().decode(bytes.subarray(local+30,local+30+word(local+26))))
    names.add(name)
    await verifyMember(bytes.subarray(start,stop),method,size(offset+24),size(offset+16))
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

export async function workbook(bytes: Uint8Array): Promise<string[][]> {
  await checkArchive(bytes)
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

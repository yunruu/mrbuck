export function requireValid(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RangeError(message)
}

export function fields(value: object, allowed: readonly string[]): void {
  requireValid(value && typeof value === 'object' && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype
    && Object.keys(value).every(key => allowed.includes(key)), 'Invalid record fields')
}

export function label(value: string): string {
  requireValid(typeof value === 'string' && value.length <= 512 && value.trim(), 'Invalid label')
  return value
}

export type Money = Readonly<{ minor: number; currency: string; scale: number }>

export function money(minor: number, currency = 'SGD', scale = 2): Money {
  requireValid(Number.isSafeInteger(minor), 'Invalid minor units')
  requireValid(typeof currency === 'string' && /^[A-Z]{3}$/.test(currency)
    && Number.isInteger(scale) && scale >= 0 && scale <= 9
    && (currency !== 'SGD' || scale === 2), 'Invalid currency or scale')
  return Object.freeze({ minor: minor || 0, currency, scale })
}

export function checkedAmount(value: Money): Money {
  fields(value, ['currency', 'scale', 'minor'])
  requireValid(value && value.currency !== undefined && value.scale !== undefined
    && value.minor !== 0, 'Invalid amount')
  return money(value.minor, value.currency, value.scale)
}

export function comparable(a: Money, b: Money): void {
  requireValid(a.currency === b.currency && a.scale === b.scale, 'Incomparable currency or scale')
}

export function negate(value: Money): Money {
  return money(-value.minor, value.currency, value.scale)
}

export function localDate(value: string): string {
  requireValid(typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value), 'Invalid posted date')
  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8))
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const max = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
  requireValid(year > 0 && max && day >= 1 && day <= max, 'Invalid posted date')
  return value
}

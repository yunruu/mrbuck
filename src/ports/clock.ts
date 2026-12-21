export type TimerHandle = number

export interface Clock {
  nowMs(): number
  nowIso(): string
  setTimeout(callback: () => void, delayMs: number): TimerHandle
  clearTimeout(handle: TimerHandle): void
}

import type { Clock, TimerHandle } from '../../ports/clock.ts'

export class SystemClock implements Clock {
  nowMs(): number {
    return Date.now()
  }

  nowIso(): string {
    return new Date(this.nowMs()).toISOString()
  }

  setTimeout(callback: () => void, delayMs: number): TimerHandle {
    return globalThis.setTimeout(callback, delayMs) as unknown as TimerHandle
  }

  clearTimeout(handle: TimerHandle): void {
    globalThis.clearTimeout(handle as unknown as ReturnType<typeof globalThis.setTimeout>)
  }
}

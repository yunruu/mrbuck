import type { BackupReminderConfig, BackupReminderStatus } from './types.ts'
import { VaultError } from './types.ts'

export const MIN_REMINDER_INTERVAL_DAYS = 1
export const MAX_REMINDER_INTERVAL_DAYS = 365
export const DEFAULT_REMINDER_INTERVAL_DAYS = 30
const MS_PER_DAY = 24 * 60 * 60 * 1000

export function createDefaultBackupReminderConfig(): BackupReminderConfig {
  return {
    enabled: true,
    intervalDays: DEFAULT_REMINDER_INTERVAL_DAYS,
    lastBackupAt: null,
    snoozedUntil: null,
    dismissedUntil: null,
  }
}

export function validateBackupReminderConfig(config: BackupReminderConfig): BackupReminderConfig {
  if (typeof config.enabled !== 'boolean') {
    throw new VaultError('INVALID_SETTINGS', 'Backup reminder enabled flag must be a boolean.')
  }
  if (
    !Number.isInteger(config.intervalDays) ||
    config.intervalDays < MIN_REMINDER_INTERVAL_DAYS ||
    config.intervalDays > MAX_REMINDER_INTERVAL_DAYS
  ) {
    throw new VaultError(
      'INVALID_SETTINGS',
      `Backup reminder interval must be an integer between ${MIN_REMINDER_INTERVAL_DAYS} and ${MAX_REMINDER_INTERVAL_DAYS} days.`,
    )
  }
  for (const field of [config.lastBackupAt, config.snoozedUntil, config.dismissedUntil]) {
    if (field !== null && Number.isNaN(Date.parse(field))) {
      throw new VaultError('INVALID_SETTINGS', 'Backup reminder timestamps must be valid ISO strings or null.')
    }
  }
  return {
    enabled: config.enabled,
    intervalDays: config.intervalDays,
    lastBackupAt: config.lastBackupAt,
    snoozedUntil: config.snoozedUntil,
    dismissedUntil: config.dismissedUntil,
  }
}

export function evaluateBackupReminder(
  config: BackupReminderConfig,
  nowMs: number,
): BackupReminderStatus {
  validateBackupReminderConfig(config)

  if (!config.enabled) {
    return {
      due: false,
      reason: 'disabled',
      nextDueAt: null,
      daysSinceLastBackup: config.lastBackupAt
        ? Math.max(0, Math.floor((nowMs - Date.parse(config.lastBackupAt)) / MS_PER_DAY))
        : null,
    }
  }

  const daysSinceLastBackup = config.lastBackupAt
    ? Math.max(0, Math.floor((nowMs - Date.parse(config.lastBackupAt)) / MS_PER_DAY))
    : null

  if (config.snoozedUntil !== null) {
    const snoozeMs = Date.parse(config.snoozedUntil)
    if (nowMs < snoozeMs) {
      return {
        due: false,
        reason: 'snoozed',
        nextDueAt: config.snoozedUntil,
        daysSinceLastBackup,
      }
    }
  }

  if (config.dismissedUntil !== null) {
    const dismissMs = Date.parse(config.dismissedUntil)
    if (nowMs < dismissMs) {
      return {
        due: false,
        reason: 'dismissed',
        nextDueAt: config.dismissedUntil,
        daysSinceLastBackup,
      }
    }
  }

  if (config.lastBackupAt === null) {
    return {
      due: true,
      reason: 'never_backed_up',
      nextDueAt: new Date(nowMs).toISOString(),
      daysSinceLastBackup: null,
    }
  }

  const lastMs = Date.parse(config.lastBackupAt)
  const dueMs = lastMs + config.intervalDays * MS_PER_DAY
  const nextDueAt = new Date(dueMs).toISOString()

  if (nowMs >= dueMs) {
    return {
      due: true,
      reason: 'overdue',
      nextDueAt,
      daysSinceLastBackup,
    }
  }

  return {
    due: false,
    reason: 'up_to_date',
    nextDueAt,
    daysSinceLastBackup,
  }
}

export function recordBackupCompleted(
  config: BackupReminderConfig,
  exportedAtIso: string,
): BackupReminderConfig {
  return validateBackupReminderConfig({
    ...config,
    lastBackupAt: exportedAtIso,
    snoozedUntil: null,
    dismissedUntil: null,
  })
}

export function snoozeBackupReminder(
  config: BackupReminderConfig,
  nowMs: number,
  snoozeDays: number,
): BackupReminderConfig {
  if (!Number.isInteger(snoozeDays) || snoozeDays < 1 || snoozeDays > 90) {
    throw new VaultError('INVALID_SETTINGS', 'Snooze duration must be an integer between 1 and 90 days.')
  }
  return validateBackupReminderConfig({
    ...config,
    snoozedUntil: new Date(nowMs + snoozeDays * MS_PER_DAY).toISOString(),
  })
}

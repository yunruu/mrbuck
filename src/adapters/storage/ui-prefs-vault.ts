import {
  createDefaultUiPreferences,
  validateUiPreferences,
  type UiPreferences,
} from '../../domain/presentation.ts'
import type { VaultService } from '../../vault/vault-service.ts'

// Opaque record ID: zero financial or account identifiers in IndexedDB metadata or AAD.
const UI_PREFS_RECORD_ID = 'mrbuck-ui-prefs'

export class UiPrefsVault {
  constructor(private readonly vault: VaultService) {}

  async read(): Promise<UiPreferences> {
    const record = await this.vault.getRecord<UiPreferences>('preference', UI_PREFS_RECORD_ID)
    if (!record) return createDefaultUiPreferences()
    return validateUiPreferences(record.payload)
  }

  async save(prefs: UiPreferences): Promise<UiPreferences> {
    const validated = validateUiPreferences(prefs)
    await this.vault.putRecord('preference', UI_PREFS_RECORD_ID, validated as unknown as Record<string, unknown>)
    return validated
  }
}

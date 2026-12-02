import type { TourStep } from './tours.types.ts'

/** «Настройки» (mockup page 12): the list and the sections its rows open (`?section=`, see `VIEW_TOURS`). */
export const SETTINGS_TOURS: Record<string, TourStep[]> = {
  // A desktop has the list of sections on the left; a phone shows the groups as cards.
  settings: [
    { target: 'settings-sections', key: 'settingsScreen.sections', side: 'right' },
    { target: 'appearance-settings', key: 'settingsScreen.appearance', side: 'bottom' },
    // «Тема»: the row opens the sheet with the modes, the palettes, import and the editor.
    { target: 'settings-theme', key: 'settings.appearance', side: 'bottom' },
    { target: 'settings-vault', key: 'settingsScreen.vault', side: 'top' },
    // «Модули»: crypto from level 3, a switch there (owner, Q17).
    { target: 'settings-modules', key: 'settingsScreen.modules', side: 'top' },
  ],
  'settings-security': [
    { target: 'settings-levels', key: 'settingsScreen.levels', side: 'bottom' },
    { target: 'settings-security-rows', key: 'settingsScreen.securityRows', side: 'top' },
  ],
  'settings-documents': [{ target: 'settings-documents', key: 'settingsDocuments.panel', side: 'top' }],
  'settings-backups': [
    { target: 'settings-backups-last', key: 'settingsScreen.backups', side: 'bottom' },
    // «Внешняя копия»: opens the sheet that turns the mirror on or off.
    { target: 'settings-external-copy', key: 'vaultLink.tour', side: 'top' },
  ],
  // The keys; the quick-add row is on a desktop only.
  'settings-sync': [
    { target: 'settings-sync-state', key: 'settingsScreen.syncState', side: 'bottom' },
    { target: 'settings-sync-devices', key: 'settingsScreen.syncDevices', side: 'top' },
    { target: 'sync-transfer', key: 'settingsScreen.syncTransfer', side: 'top' },
    { target: 'pair-qr-join', key: 'pairQr.join', side: 'top' },
    { target: 'pair-qr-show', key: 'pairQr.show', side: 'top' },
  ],
  'settings-sync-history': [{ target: 'settings-sync-history', key: 'settingsScreen.syncHistory', side: 'bottom' }],
  'settings-notifications': [{ target: 'settings-notifications', key: 'settingsScreen.notifications', side: 'bottom' }],
  'settings-device': [
    { target: 'settings-autostart', key: 'settingsScreen.autostart', side: 'bottom' },
    { target: 'settings-quick-add', key: 'quickAdd.shortcutTour', side: 'bottom' },
  ],
  'settings-sources': [
    { target: 'settings-sources', key: 'settingsScreen.sources', side: 'bottom' },
    // The data sources joined this section from «Автоматизации» (Q33).
    { target: 'source-new', key: 'planningSources.add', side: 'bottom' },
    // The crypto module's own blocks: shown only while the module is on, else skipped.
    { target: 'crypto-addresses', key: 'cryptoSettings.addresses', side: 'bottom' },
    { target: 'crypto-networks', key: 'cryptoSettings.networks', side: 'top' },
    { target: 'crypto-wipe', key: 'cryptoSettings.wipe', side: 'top' },
  ],
}

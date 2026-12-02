import type { TourStep } from './tours.types.ts'

/**
 * Tours of dialogs: they have no route and start from a button inside the dialog (`useTour().start(id)`); steps whose
 * element is not on screen are skipped. `check-onboarding` accepts these ids (`DIALOG_TOUR_IDS`).
 */
export const CALCULATOR_TOUR = 'calculator'
export const PAIR_DEVICE_TOUR = 'pair-device'

export const VAULT_NEEDS_TOUR = 'vaultCreateNeeds'

export const DIALOG_TOURS: Record<string, TourStep[]> = {
  // The savings calculator (a dialog since 2026-12-02): saved calculations, what to find, stages, prefill, the result,
  // the comparison, the year table.
  [CALCULATOR_TOUR]: [
    { target: 'calc-scenarios', key: 'planningCalculator.scenarios', side: 'bottom' },
    { target: 'calc-mode', key: 'planningCalculator.mode', side: 'bottom' },
    { target: 'calc-stages', key: 'planningCalculator.stages', side: 'top' },
    { target: 'calc-prefill', key: 'planningCalculator.prefill', side: 'top' },
    { target: 'calc-result', key: 'planningCalculator.result', side: 'left' },
    { target: 'calc-compare', key: 'planningCalculator.compare', side: 'top' },
    { target: 'calc-overlay', key: 'planningCalculator.overlay', side: 'top' },
    { target: 'calc-table', key: 'planningCalculator.table', side: 'top' },
  ],
  // «Добавить устройство»: the choice, the shown QR and code, the way to connect; only what the open screen has.
  [PAIR_DEVICE_TOUR]: [
    { target: 'pair-qr-choice', key: 'pairQr.choice', side: 'bottom' },
    { target: 'pair-qr-show', key: 'pairQr.show', side: 'bottom' },
    { target: 'pair-qr-code', key: 'pairQr.code', side: 'top' },
    { target: 'pair-qr-join', key: 'pairQr.join', side: 'bottom' },
  ],
  // The create wizard's third step «Что нужно»: the level, then the modules.
  [VAULT_NEEDS_TOUR]: [
    { target: 'vault-needs-level', key: 'vaultCreate.needsLevel', side: 'bottom' },
    { target: 'vault-needs-modules', key: 'vaultCreate.needsModules', side: 'top' },
  ],
}

export const DIALOG_TOUR_IDS: ReadonlySet<string> = new Set(Object.keys(DIALOG_TOURS))

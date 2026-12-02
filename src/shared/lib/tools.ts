import { ref } from 'vue'

/**
 * The small tools as dialogs (owner, 2026-12-02: simple pages become pop-ups). Each is one flag for the app, drawn by
 * the shell and opened from anywhere (the profile menu, Ctrl K, a settings row); the converter keeps its own flag in
 * `converter.ts`.
 */
export const calculatorOpen = ref(false)
/** The saved scenario the calculator starts on; `null` — a fresh calculation. */
export const calculatorScenario = ref<string | null>(null)

export function openCalculator(scenario: string | null = null) {
  calculatorScenario.value = scenario
  calculatorOpen.value = true
}

export const ratesOpen = ref(false)

export function openRates() {
  ratesOpen.value = true
}

/** The list of the tools: the profile menu's one row opens it. */
export const toolsOpen = ref(false)

export function openTools() {
  toolsOpen.value = true
}

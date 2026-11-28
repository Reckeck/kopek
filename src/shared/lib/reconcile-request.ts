import { ref } from 'vue'

/** The correction «Изменить сверку» edits; the shell's reconcile dialog is open while it is set. */
export const reconcileEdit = ref<Transaction | null>(null)

/** Opens the reconcile dialog on a correction: saving replaces it. */
export function openReconcileEdit(tx: Transaction) {
  reconcileEdit.value = tx
}

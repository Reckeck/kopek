import { ref } from 'vue'

/** The help dialog (Ctrl K › «Справка», or `?`): one flag, so the palette and the shell share it. */
const open = ref(false)

export function useHelp() {
  return { open, show: () => (open.value = true) }
}

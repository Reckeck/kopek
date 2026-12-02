import { Bitcoin, Briefcase, House } from 'lucide-vue-next'

/** The switchable modules in the order they are shown, with the glyph of each; texts are `levels.module.<id>.*`. */
export const MODULE_ENTRIES = [
  { id: 'crypto', icon: Bitcoin },
  { id: 'business', icon: Briefcase },
  { id: 'property', icon: House },
] as const

export type ModuleEntryId = (typeof MODULE_ENTRIES)[number]['id']

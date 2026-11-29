import { hotkeyLabel } from '@/shared/lib/hotkeys'

/** A shortcut: its key chips (a chip is one key or a short combination) and the i18n key of what it does. */
export interface HelpShortcut {
  keys: string[]
  label: string
  /** Only where there is a sidebar (not on a phone). */
  desktopOnly?: boolean
}

export interface HelpShortcutGroup {
  title: string
  rows: HelpShortcut[]
}

const mod = () => hotkeyLabel('saveAndNext').split(' ')[0] ?? 'Ctrl'
const alt = () => hotkeyLabel('section1').split(' ')[0] ?? 'Alt'

/** What the palette finds, in the order of its groups: only what `use-palette-search` and `use-palette-index` really index. */
export const SEARCH_FINDS = ['operations', 'wallets', 'entities', 'sections', 'commands'] as const

/** The keys the app registers (hotkeys.ts, the dialogs and pages that listen for their own), grouped by where they work. */
export function helpShortcuts(): HelpShortcutGroup[] {
  return [
    {
      title: 'helpCenter.group.everywhere',
      rows: [
        { keys: [hotkeyLabel('palette')], label: 'helpCenter.keys.palette' },
        { keys: [hotkeyLabel('quickAdd')], label: 'helpCenter.keys.quickAdd' },
        { keys: [hotkeyLabel('sidebar')], label: 'helpCenter.keys.sidebar', desktopOnly: true },
        { keys: [`${alt()} 1…5`], label: 'helpCenter.keys.sections' },
        { keys: ['?'], label: 'helpCenter.keys.help' },
        { keys: ['Esc', `${alt()} ←`], label: 'helpCenter.keys.back' },
      ],
    },
    {
      title: 'helpCenter.group.palette',
      rows: [
        { keys: ['↑', '↓'], label: 'helpCenter.keys.choose' },
        { keys: ['Enter'], label: 'helpCenter.keys.open' },
        { keys: ['Shift Enter'], label: 'helpCenter.keys.peek' },
        { keys: ['→', '←'], label: 'helpCenter.keys.rowActions' },
        { keys: [`${mod()} Enter`], label: 'helpCenter.keys.recordIntoCategory' },
        { keys: ['Esc'], label: 'helpCenter.keys.closePalette' },
      ],
    },
    {
      title: 'helpCenter.group.quickAdd',
      rows: [
        { keys: ['Enter'], label: 'helpCenter.keys.saveClose' },
        { keys: [hotkeyLabel('saveAndNext')], label: 'helpCenter.keys.saveNext' },
        { keys: [hotkeyLabel('saveAndLink')], label: 'helpCenter.keys.saveLink' },
      ],
    },
    {
      title: 'helpCenter.group.calendar',
      rows: [
        { keys: ['←', '→', '↑', '↓'], label: 'helpCenter.keys.calendarDay' },
        { keys: ['Home', 'End'], label: 'helpCenter.keys.calendarWeek' },
        { keys: ['PageUp', 'PageDown'], label: 'helpCenter.keys.calendarMonth' },
        { keys: ['Esc'], label: 'helpCenter.keys.calendarSpan' },
      ],
    },
    {
      title: 'helpCenter.group.lists',
      rows: [{ keys: ['Esc'], label: 'helpCenter.keys.listsEsc' }],
    },
  ]
}

/** Where an arrow key belongs to something else: a field, a menu, a tab row, a slider, a chart. */
const OWN_ARROWS = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  ...['menu', 'listbox', 'tablist', 'radiogroup', 'slider', 'grid', 'tree', 'combobox'].map(
    (role) => `[role="${role}"]`,
  ),
].join(', ')

/**
 * Which neighbour a key press asks the card for: ← the previous row, → the next one. Nothing with a modifier, from
 * a field or a widget with arrows of its own, when a handler took the key, or while a dialog covers the card
 * (`modal`: the card is itself the one open dialog).
 */
export function stepKey(event: KeyboardEvent, modal: boolean, root: ParentNode = document): 'previous' | 'next' | null {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return null
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null
  const target = event.target as Element | null
  if (target?.closest?.(OWN_ARROWS)) return null
  const dialogs = root.querySelectorAll('[role="dialog"][data-state="open"]').length
  if (dialogs > (modal ? 1 : 0)) return null
  return event.key === 'ArrowLeft' ? 'previous' : 'next'
}

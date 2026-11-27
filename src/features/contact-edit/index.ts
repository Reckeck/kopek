/**
 * Export surface of the contact editor.
 * - `ContactEditor`: «Контакт» — a new contact or the edit of one: name, kind, group, requisites (board 848944).
 * - `requisiteTitle`, `requisiteDetail`: a requisite as one line («Тинькофф •• 4412», «TQ7k…x9Lp») and what goes under it.
 * - `REQUISITE_ICONS`: a requisite row's round icon by its kind.
 */
export { default as ContactEditor } from './ui/ContactEditor.vue'
export { requisiteDetail, requisiteTitle } from './lib/contact-draft'
export { REQUISITE_ICONS } from './lib/requisite-icons'

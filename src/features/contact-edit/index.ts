/**
 * Export surface of the contact editor.
 * - `ContactEditor`: «Контакт» — a new contact or the edit of one: name, kind, group, requisites (board 848944), the
 *   own fields of a company (country set), a person (birthday) or an exchanger (platform, P2P).
 * - `NewContactEditor`: the editor of «+ Новый контакт» asked in a picker, for the name typed there (`null` — closed).
 * - `ContactGroupDialog`, `useContactGroupEdit`: a group's «Переименовать» / «Перенести всех» / «Разгруппировать».
 * - `ContactImportDialog`: «Импорт контактов» from a vCard or a CSV (T149).
 * - `DuplicateDialog`: «Похоже на …» — two look-alike contacts side by side, «Это разные» (board 861555).
 * - `requisiteTitle`, `requisiteDetail`: a requisite as one line («Тинькофф •• 4412», «TQ7k…x9Lp») and what goes under it.
 * - `REQUISITE_ICONS`: a requisite row's round icon by its kind.
 * - `countryName`, `requisiteLabelKey`, `requisiteSetOf`: a country's name in the UI language, a requisite field's label
 *   key in its set, the set of a country.
 */
export { default as ContactEditor } from './ui/ContactEditor.vue'
export { default as NewContactEditor } from './ui/NewContactEditor.vue'
export { default as ContactImportDialog } from './ui/ContactImportDialog.vue'
export { default as ContactGroupDialog } from './ui/ContactGroupDialog.vue'
export { default as DuplicateDialog } from './ui/DuplicateDialog.vue'
export { useContactGroupEdit } from './model/use-contact-group-edit'
export { requisiteDetail, requisiteTitle } from './lib/contact-draft'
export { countryName, requisiteLabelKey, setOf as requisiteSetOf } from './lib/company-fields'
export { REQUISITE_ICONS } from './lib/requisite-icons'

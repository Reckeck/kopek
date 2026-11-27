import type { ContactListRow } from './contacts-list'

type Translate = (key: string, params?: Record<string, unknown>) => string

/**
 * The line under a contact's name on «Контакты» (board 850008): «клиент» / «поставщик» for a company with a role,
 * the kind otherwise; then the group (not when the list is nested under groups), «похоже на …» and «дозаполнить».
 */
export function contactLine(row: ContactListRow, t: Translate, withGroup = true): string {
  const roles = [row.client && t('companyFields.role.client'), row.supplier && t('companyFields.role.supplier')].filter(
    Boolean,
  )
  const what = (roles.length ? roles.join(', ') : t(`contactKind.${row.kind}`)).toLowerCase()
  return [
    what,
    withGroup ? row.group : '',
    row.lookalike ? t('contactDuplicates.lookalike', { name: row.lookalike }) : '',
    row.missing ? t('contactsScreen.incomplete') : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

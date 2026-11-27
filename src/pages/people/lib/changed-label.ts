import { requisiteLabelKey, requisiteSetOf } from '@/features/contact-edit'

import type { RequisitesEntry } from './requisites-history'

type Translate = (key: string, params?: Record<string, unknown>) => string

const OWN_KEYS: Record<string, string> = {
  bank_name: 'companyFields.field.bank_name',
  signer: 'companyFields.signer',
  basis: 'companyFields.basis',
}

/**
 * The line under a version on «История реквизитов» (board 861206): what it changed, «адрес: ул. Мясницкая, д. 12 ·
 * КПП 770901001», and «действуют сейчас» for the current one.
 */
export function changedLine(entry: RequisitesEntry, t: Translate): string {
  const set = requisiteSetOf(entry.requisites.country)
  const parts = entry.changed.slice(0, 2).map((change) => {
    const key = OWN_KEYS[change.field] ?? requisiteLabelKey(change.field as RequisiteField, set)
    return `${t(key)}: ${change.value || '—'}`
  })
  if (entry.current) parts.push(t('requisitesHistory.inEffect'))
  return parts.join(' · ')
}

/** The version's span: «С 3 ноября 2026», «14 марта – 2 ноября 2026», «До 14 марта 2026», «Всегда». */
export function spanTitle(entry: RequisitesEntry, t: Translate, day: (value: string) => string): string {
  if (entry.from && entry.until) {
    const sameYear = entry.from.slice(0, 4) === entry.until.slice(0, 4)
    const start = sameYear ? day(entry.from).replace(/\s*\d{4}$/, '') : day(entry.from)
    return `${start} – ${day(entry.until)}`
  }
  if (entry.from) return t('requisitesHistory.since', { date: day(entry.from) })
  if (entry.nextFrom) return t('requisitesHistory.until', { date: day(entry.nextFrom) })
  return t('requisitesHistory.always')
}

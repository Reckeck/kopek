import { i18n } from '@/shared/config/i18n'

/** The contract's last day must not come before its first (`check_contract` in Rust says the same). */
export function contractEndIssue(from: string, to: string): string | null {
  return from && to && to < from ? i18n.global.t('rentContract.endBeforeStart') : null
}

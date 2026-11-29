// check-ui-ignore intl-cache: plural rules are cached below; the list formatter is rare
import { activeLocale } from '@/shared/lib/locale'

const pluralRules = new Map<string, Intl.PluralRules>()

/**
 * The CLDR form of a count for a locale: `one`, `few`, `many` or `other`.
 * Messages that agree with a number are keyed `<key>.<form>` — vue-i18n's
 * «a | b | c» has no Russian rules.
 */
export function pluralForm(count: number, locale: string): Intl.LDMLPluralRule {
  let rule = pluralRules.get(locale)
  if (!rule) {
    rule = new Intl.PluralRules(locale)
    pluralRules.set(locale, rule)
  }
  return rule.select(count)
}

/** `3 and 5`, `3, 5 and 9`: a short list joined the way the UI language joins it. */
export function formatList(items: string[], locale: string = activeLocale.value): string {
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items)
}

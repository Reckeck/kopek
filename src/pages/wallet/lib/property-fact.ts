import { propertyFieldsOf, propertyKindOf } from '@/entities/store'
import { formatDate, formatQuantity } from '@/shared/lib/format'

/** One fact of «Объект» that has an editor of its own (owner 07.12: a tap on «Адрес» edits the address). */
export type PropertyFact = 'address' | 'area' | 'payDay' | 'model' | 'plate' | 'kasko' | 'purchase'

/** The facts a property of this kind shows, in the card's order; the purchase row is added by the card. */
export function propertyFactsOf(info: PropertyInfo | null | undefined): PropertyFact[] {
  const kind = propertyKindOf(info?.category)
  const fields = propertyFieldsOf(kind, Boolean(info?.rented))
  const facts: PropertyFact[] = []
  if (fields.car) facts.push('model', 'plate')
  if (fields.address) facts.push('address')
  if (fields.area) facts.push('area')
  if (fields.payDay) facts.push('payDay')
  if (fields.car) facts.push('kasko')
  return facts
}

/** What a fact's row reads; `''` when it is not set. `day` words a day of the month («5-го»). */
export function propertyFactValue(
  fact: PropertyFact,
  info: PropertyInfo | null | undefined,
  words: { squareMetres: string; sotki: string; day: (day: number) => string },
): string {
  if (!info) return ''
  const day = (value: string | null | undefined) => (value ? formatDate(`${value}T12:00`) : '')
  switch (fact) {
    case 'address':
      return info.address.trim()
    case 'area':
      if (!info.area) return ''
      return `${formatQuantity(info.area, 2)} ${propertyKindOf(info.category) === 'land' ? words.sotki : words.squareMetres}`
    case 'payDay':
      return info.utilities_pay_day ? words.day(info.utilities_pay_day) : ''
    case 'model':
      return [info.car?.model, info.car?.year].filter(Boolean).join(' · ')
    case 'plate':
      return info.car?.plate ?? ''
    case 'kasko':
      return day(info.car?.kasko_until)
    case 'purchase':
      return day(info.purchased_at)
  }
}

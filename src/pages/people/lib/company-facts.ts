import { requisiteLabelKey, requisiteSetOf as setOf } from '@/features/contact-edit'
import { countryName } from '@/shared/lib/country-name'

type Translate = (key: string, params?: Record<string, unknown>) => string

/** One line of a company's card: a name on the left, a value on the right. */
export interface CompanyFact {
  key: string
  label: string
  value: string
}

/** «40702 810 … 4321»: a long account number shortened to its head and tail. */
export function shortAccount(value: string): string {
  const compact = value.replace(/\s+/g, '')
  return compact.length > 12 ? `${compact.slice(0, 5)} ${compact.slice(5, 8)} … ${compact.slice(-4)}` : compact
}

/**
 * «Реквизиты» of a company (board 860507 / 1015558): Страна, ИНН / КПП (the set's name of the number), ОГРН, Юр. адрес,
 * the account (р/с, IBAN or the local one) and «Банк · БИК»; an empty field is left out.
 */
export function companyFacts(requisites: CompanyRequisites, t: Translate, locale: string): CompanyFact[] {
  const set = setOf(requisites.country)
  const bank = requisites.bank
  const label = (field: RequisiteField) => t(requisiteLabelKey(field, set))
  const name = countryName(requisites.country, locale)
  const taxLabel = requisites.kpp ? `${label('tax_id')} / ${label('kpp')}` : label('tax_id')
  const account = bank.iban || bank.account
  const bankCode = bank.bic || bank.swift
  const facts: CompanyFact[] = [
    { key: 'country', label: label('country'), value: set === 'eu' ? `${name} · ${t('companyFields.eu')}` : name },
    { key: 'tax_id', label: taxLabel, value: [requisites.tax_id, requisites.kpp].filter(Boolean).join(' / ') },
    { key: 'registration_number', label: label('registration_number'), value: requisites.registration_number },
    { key: 'legal_address', label: label('legal_address'), value: requisites.legal_address },
    {
      key: 'account',
      label: bank.iban ? label('iban') : label('account'),
      value: account ? shortAccount(account) : '',
    },
    {
      key: 'bank',
      label: [t('companyFields.field.bank_name'), bank.bic ? label('bic') : label('swift')].join(' · '),
      value: [bank.bank_name, bankCode].filter(Boolean).join(' · '),
    },
  ]
  return facts.filter((fact) => fact.value)
}

/** «Для договоров и отправки» (board 860507): «В лице», «Основание», the contact person, «Почта». */
export function contractFacts(profile: CompanyProfile, t: Translate): CompanyFact[] {
  return [
    { key: 'signer', label: t('companyFields.signer'), value: profile.requisites.signer },
    { key: 'basis', label: t('companyFields.basis'), value: profile.requisites.basis },
    { key: 'person', label: t('companyFields.contactPerson'), value: profile.contact_person },
    { key: 'email', label: t('companyFields.docsEmail'), value: profile.docs_email },
  ].filter((fact) => fact.value)
}

/** «По умолчанию в документах» (board 860507): language, currency, payment term. */
export function defaultFacts(profile: CompanyProfile, t: Translate): CompanyFact[] {
  const defaults = profile.defaults
  return [
    { key: 'language', label: t('companyFields.language'), value: defaults.language.toUpperCase().replace('+', ' + ') },
    { key: 'currency', label: t('companyFields.currency'), value: defaults.currency?.toUpperCase() ?? '' },
    {
      key: 'days',
      label: t('companyFields.paymentDays'),
      value: defaults.payment_days == null ? '' : t('companyFields.days', { count: defaults.payment_days }),
    },
  ].filter((fact) => fact.value)
}

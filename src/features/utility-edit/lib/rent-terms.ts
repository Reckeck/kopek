import { integerInRange, nonNegativeAmount, positiveAmount, required } from '@/shared/lib/form'

import { DEFAULT_REMIND_DAYS } from '../utility-edit.constants'
import { contractEndIssue } from './contract-term'

/**
 * A rented home's rent, entered once (owner 07.12: «аренду вводим один раз»): every fact of the rent and the few facts
 * of the home, as typed. The same draft is the create form's and the edit dialog's; `rentItemInput` and
 * `rentHomePatch` say where each fact is stored, so no fact has two fields.
 */
export interface RentTermsDraft {
  amount: string
  /** The rent's currency: the rent item's and the home's (`PropertyInfo.currency`) alike. */
  currency: string
  /** The day of the month the rent is paid; `null` until picked. A new home's utilities are paid the same day. */
  dueDay: number | null
  deposit: string
  /** «Залог уже внесён»: the deposit was paid before the home was added, the first payment does not carry it. */
  depositSettled: boolean
  /** The contract term, `YYYY-MM-DD`; `''` = not set. */
  contractFrom: string
  contractTo: string
  remindDays: string
  /** The company paid — the home's own contact; `''` = none. */
  contactId: string
  /** The wallet the rent is paid from; `''` = any. */
  storeId: string
  address: string
  area: string
}

export type RentTermsField = 'rentAmount' | 'rentDueDay' | 'rentDeposit' | 'rentContractTo' | 'rentArea'

export const emptyRentTerms = (currency: string): RentTermsDraft => ({
  amount: '',
  currency,
  dueDay: null,
  deposit: '',
  depositSettled: false,
  contractFrom: '',
  contractTo: '',
  remindDays: String(DEFAULT_REMIND_DAYS),
  contactId: '',
  storeId: '',
  address: '',
  area: '',
})

type Rent = Extract<UtilityKind, { housing: unknown }>['housing']
const rentOf = (item: UtilityItem | null | undefined): Rent | null =>
  item && 'housing' in item.kind ? item.kind.housing : null

/**
 * The currency a new rent starts in: the vault's latest rent (a second home is usually rented in the same money),
 * else the budget's, else the base currency.
 */
export function rentCurrencyDefault(
  items: readonly UtilityItem[] | undefined,
  budget: string | null | undefined,
  base: string,
): string {
  const last = [...(items ?? [])].reverse().find((item) => 'housing' in item.kind && item.currency)
  return (last?.currency || budget || base).toLowerCase()
}

/** The draft of a saved rent: the item's terms, the home's company (an older vault kept it on the item), address and area. */
export function rentTermsOf(
  store: Store,
  item: UtilityItem | null | undefined,
  fallbackCurrency: string,
): RentTermsDraft {
  const rent = rentOf(item)
  const info = store.property
  return {
    amount: rent?.amount ?? '',
    currency: (item?.currency || info?.currency || fallbackCurrency).toLowerCase(),
    dueDay: rent?.due_day ?? info?.utilities_pay_day ?? null,
    deposit: rent?.deposit ?? '',
    depositSettled: Boolean(rent?.deposit_settled),
    contractFrom: rent?.contract_from ?? '',
    contractTo: rent?.contract_to ?? '',
    remindDays: String(rent?.remind_days ?? DEFAULT_REMIND_DAYS),
    contactId: store.contact_id ?? rent?.contact_id ?? '',
    storeId: item?.store_id ?? '',
    address: info?.address ?? '',
    area: info?.area == null ? '' : String(info.area),
  }
}

/** «Договор до» a year after «Договор с», less a day — the usual term, offered while the end is empty. */
export function contractEndDefault(from: string): string {
  const start = new Date(`${from}T12:00:00Z`)
  if (Number.isNaN(start.getTime())) return ''
  const end = new Date(Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), start.getUTCDate() - 1, 12))
  return end.toISOString().slice(0, 10)
}

/** Whether a typed deposit counts (above zero): only then «Залог уже внесён» means anything. */
export const hasDeposit = (draft: Pick<RentTermsDraft, 'deposit'>): boolean =>
  Number(draft.deposit.trim().replace(',', '.')) > 0

/** A contract that began before today was paid for already: its deposit starts as settled. */
export const depositSettledDefault = (contractFrom: string, today: string): boolean =>
  Boolean(contractFrom) && contractFrom < today

/** The form's checks: the rent and its day are required, the rest optional. */
export function rentTermsErrors(draft: RentTermsDraft): Record<RentTermsField, string | null> {
  return {
    rentAmount: positiveAmount(draft.amount),
    rentDueDay:
      required(draft.dueDay === null ? '' : String(draft.dueDay)) ?? integerInRange(String(draft.dueDay), 1, 31),
    rentDeposit: nonNegativeAmount(draft.deposit),
    rentContractTo: contractEndIssue(draft.contractFrom, draft.contractTo),
    rentArea: nonNegativeAmount(draft.area),
  }
}

/** No error for any field: a form that is not about a rent passes. */
export const noRentErrors = (): Record<RentTermsField, string | null> => ({
  rentAmount: null,
  rentDueDay: null,
  rentDeposit: null,
  rentContractTo: null,
  rentArea: null,
})

/**
 * The rent item a draft saves. `before` keeps what the form does not ask (the automation, the category, whether it is
 * on, a legacy contact). The company is the home's (`Store.contact_id`), so a new item keeps no copy.
 */
export function rentItemInput(
  home: { id: string; name: string },
  draft: RentTermsDraft,
  before?: UtilityItem | null,
): UtilityInput {
  const old = rentOf(before)
  return {
    name: before?.name ?? home.name,
    active: before?.active ?? true,
    kind: {
      housing: {
        amount: draft.amount.trim(),
        deposit: draft.deposit.trim() || null,
        due_day: draft.dueDay ?? 1,
        automation_id: old?.automation_id ?? null,
        contract_from: draft.contractFrom || null,
        contract_to: draft.contractTo || null,
        remind_days: Number(draft.remindDays) || DEFAULT_REMIND_DAYS,
        contact_id: old?.contact_id ?? null,
        // Stored only when set: an item without a settled deposit stays as older builds wrote it.
        ...(hasDeposit(draft) && draft.depositSettled ? { deposit_settled: true } : {}),
      },
    },
    currency: draft.currency,
    property_id: home.id,
    store_id: draft.storeId || null,
    category: before?.category ?? 'rent_mortgage',
  }
}

/**
 * What a draft says about the home itself: its company and, in `PropertyInfo`, the address and area. The currency is
 * the home's only while it is rented: an owned home with a rent (an older vault) keeps the currency it is valued in.
 */
export function rentHomePatch(
  store: Pick<Store, 'property'>,
  draft: RentTermsDraft,
): { contactId: string | null; address: string; area: string | null; currency: string } {
  const rented = Boolean(store.property?.rented)
  return {
    contactId: draft.contactId || null,
    address: draft.address.trim(),
    area: draft.area.trim() || null,
    currency: rented ? draft.currency : (store.property?.currency ?? draft.currency),
  }
}

/** Whether saving a draft has to write the home too (its company, address, area or currency changed). */
export function homeChanged(store: Store, draft: RentTermsDraft): boolean {
  const patch = rentHomePatch(store, draft)
  const info = store.property
  return (
    (store.contact_id ?? null) !== patch.contactId ||
    (info?.address ?? '') !== patch.address ||
    (info?.area == null ? null : String(info.area)) !== patch.area ||
    (info?.currency ?? '').toLowerCase() !== patch.currency.toLowerCase()
  )
}

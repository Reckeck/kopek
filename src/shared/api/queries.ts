import { computed, type MaybeRefOrGetter, toRef, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { setCategoryLooks } from '@/shared/lib/category-look'
import { registerStoreTreePrograms } from '@/shared/lib/loyalty-programs'
import { registerStoreTreeColors } from '@/shared/lib/store-tint'
import { STORE_TREE_QUERY_KEY } from '@/shared/lib/store-tree'

import { call } from './ipc'

/**
 * The lists half the screens read: one definition each, so every screen shares
 * one cache entry with the same key and the same fetch (and a change to how it
 * is loaded happens in one place). `enabled` waits for the dialog or the field
 * that needs the list.
 */
export const useStoreTree = (enabled: MaybeRefOrGetter<boolean> = true) =>
  useQuery({
    queryKey: STORE_TREE_QUERY_KEY,
    queryFn: async () => {
      const tree = await call<StoreTreeNode[]>('get_store_tree')
      registerStoreTreePrograms(tree)
      registerStoreTreeColors(tree)
      return tree
    },
    enabled: toRef(enabled),
  })

/** Cashback and points of a month or a year (`get_cashback_report`); the bonuses page and its widgets read one entry per period. */
export const useCashbackReport = (period: MaybeRefOrGetter<'month' | 'year'>) =>
  useQuery({
    queryKey: computed(() => ['cashback', toValue(period)]),
    placeholderData: keepPreviousData,
    queryFn: () => call<CashbackReport>('get_cashback_report', { period: toValue(period) }),
  })

/** «Сколько заплатил налогов» of `first..last` (`YYYY-MM-DD`) in the base currency (`get_taxes_paid`). */
export const useTaxesPaid = (
  first: MaybeRefOrGetter<string>,
  last: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) =>
  useQuery({
    enabled: computed(() => toValue(enabled)),
    queryKey: computed(() => ['taxes-paid', toValue(first), toValue(last)]),
    placeholderData: keepPreviousData,
    queryFn: () => call<TaxesPaidReport>('get_taxes_paid', { from: toValue(first), to: toValue(last) }),
  })

export const useContacts = (enabled: MaybeRefOrGetter<boolean> = true) =>
  useQuery({ queryKey: ['contacts'], queryFn: () => call<Contact[]>('list_contacts'), enabled: toRef(enabled) })

/** Net debt per contact and asset (`get_contact_balances`). */
export const useContactBalances = (enabled: MaybeRefOrGetter<boolean> = true) =>
  useQuery({
    queryKey: ['contacts', 'balances'],
    queryFn: () => call<ContactBalance[]>('get_contact_balances'),
    placeholderData: keepPreviousData,
    enabled: toRef(enabled),
  })

/** One summary per contact for the contacts table (`list_contact_summaries`); operations and prices refresh it. */
export const CONTACT_SUMMARIES_KEY = ['contacts', 'summaries']

export const useContactSummaries = (enabled: MaybeRefOrGetter<boolean> = true) =>
  useQuery({
    queryKey: CONTACT_SUMMARIES_KEY,
    queryFn: () => call<ContactSummary[]>('list_contact_summaries'),
    placeholderData: keepPreviousData,
    enabled: toRef(enabled),
  })

export const useCategories = (enabled: MaybeRefOrGetter<boolean> = true) =>
  useQuery({
    queryKey: ['categories'],
    // The user's icons and colours reach every `categoryIcon(key)` through the registry this fills.
    queryFn: async () => {
      const categories = await call<Category[]>('list_categories')
      setCategoryLooks(categories)
      return categories
    },
    enabled: toRef(enabled),
  })

/** Which operations belong to which property (`tx_property_links`); every saved operation refreshes it. */
export const TX_PROPERTY_LINKS_KEY = ['tx-property-links']

/** The emergency fund (`emergency_fund_get`): the wallet switch and the checkup both change it. */
export const EMERGENCY_FUND_KEY = ['emergency-fund']
/** The capital checkup (`capital_health`): every change to the fund or its settings refreshes it. */
export const CAPITAL_HEALTH_KEY = ['capital-health']

/** The fund status, shared by the wallet switch and the checkup. */
export const useEmergencyStatus = () =>
  useQuery({ queryKey: EMERGENCY_FUND_KEY, queryFn: () => call<EmergencyStatus>('emergency_fund_get') })

/** The baskets and hand-placed assets (`asset_classes_get`). */
export const ASSET_CLASSES_KEY = ['asset-classes']
/** Where the month's free money goes (`topup_advice`); the amount is appended to the key. */
export const TOPUP_ADVICE_KEY = ['topup-advice']

/** The baskets, shared by the editor, the store field and the top-up helper. */
export const useAssetClasses = (enabled: MaybeRefOrGetter<boolean> = true) =>
  useQuery({
    queryKey: ASSET_CLASSES_KEY,
    queryFn: () => call<AssetClassesView>('asset_classes_get'),
    enabled: toRef(enabled),
  })

/**
 * The month's pace (`get_month_pace`), shared by `Daily budget`, `This month` and the Budget page; `basis` is the
 * reading switch (B12, `period` by default) and part of the key.
 */
export const useMonthPace = (basis: MaybeRefOrGetter<'period' | 'money_date'> = 'period') =>
  useQuery({
    queryKey: computed(() => ['month-pace', toValue(basis)]),
    queryFn: () => call<MonthPace>('get_month_pace', { basis: toValue(basis) }),
    placeholderData: keepPreviousData,
  })

/** Saved calculator scenarios (`calc_scenarios_list`); the calculator's own mutations refresh this key. */
export const CALC_SCENARIOS_KEY = ['calc-scenarios']
export const useCalcScenarios = () =>
  useQuery({ queryKey: CALC_SCENARIOS_KEY, queryFn: () => call<CalcScenario[]>('calc_scenarios_list') })

/** Every file and link (`list_attachments` without an owner): the paperclips in the lists; any change under `attachments` refreshes it. */
export const useAllAttachments = (enabled: MaybeRefOrGetter<boolean> = true) =>
  useQuery({
    queryKey: ['attachments', 'all'],
    queryFn: () => call<Attachment[]>('list_attachments', { input: { owner: null } }),
    enabled: toRef(enabled),
  })

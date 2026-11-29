import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  CreditCard,
  MessageSquare,
  Plus,
} from 'lucide-vue-next'

import { useCategories, useContacts, useStoreTree } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import { formatMoney } from '@/shared/lib/format'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { useSettingsStore } from '@/shared/store/settings'
import type { PickerOption } from '@/shared/ui/option-picker'

import { RULE_ACTIONS, RULE_EVENTS, type RuleDraft, type RuleEvent } from '@/shared/lib/rule-graph'

const EVENT_ICON = { payment: ArrowUpRight, topup: ArrowDownLeft, schedule: CalendarDays, balance: CreditCard }
const EVENT_GROUP: Record<RuleEvent, string> = {
  payment: 'operations',
  topup: 'operations',
  schedule: 'time',
  balance: 'state',
}
const ACTION_ICON = { payment: Plus, transfer: ArrowLeftRight, remind: Bell, notify: MessageSquare }
const DAYS = Array.from({ length: 28 }, (_, index) => String(index + 1))

/** What the rule editor shows: the pickers' items, the names behind ids and the plain-language summary. */
export function useRuleWords(rule: Ref<RuleDraft>) {
  const { t } = useI18n()
  const settings = useSettingsStore()
  const tree = useStoreTree()
  const categories = useCategories()
  const contacts = useContacts()

  const stores = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived))
  const categoryList = computed(() => categoryOptions(categories.data.value, t))

  const events = computed<PickerOption[]>(() =>
    RULE_EVENTS.map((event) => ({
      value: event,
      label: t(`rule.event.${event}`),
      hint: event === 'schedule' ? t('rule.event.scheduleHint') : undefined,
      icon: EVENT_ICON[event],
      group: t(`rule.group.${EVENT_GROUP[event]}`),
    })),
  )
  const actions = computed<PickerOption[]>(() =>
    RULE_ACTIONS.map((action) => ({ value: action, label: t(`rule.action.${action}`), icon: ACTION_ICON[action] })),
  )
  const categoryChoices = computed<PickerOption[]>(() => [
    { value: '', label: t('rule.anyCategory') },
    ...categoryList.value.map((option) => ({ value: option.value, label: option.label, group: option.groupLabel })),
  ])
  const days = computed<PickerOption[]>(() => DAYS.map((day) => ({ value: day, label: t('rule.dayOf', { day }) })))

  const storeName = (id: string) => stores.value.find((node) => node.store.id === id)?.store.name ?? ''
  const contactName = (id: string) => (contacts.data.value ?? []).find((contact) => contact.id === id)?.name ?? ''
  const categoryName = (key: string) => categoryList.value.find((option) => option.value === key)?.label ?? ''
  // money: plain — a row's value and the summary sentence are one line of text
  const money = (amount: string) => (amount ? formatMoney(amount, { currency: settings.baseCurrency }) : '')

  /** A part of the sentence, or nothing when its value is not set yet. */
  const part = (key: string, value: string, name: string) => (value ? t(key, { [name]: value }) : '')

  /**
   * «Когда на Тинькофф приходит доход с категорией «Зарплата», перевести 20 000 ₽ на «Подушка» — после моего «да».»
   * What is not set yet is left out: «Когда на любой счёт приходит доход, перевести — после моего «да».»
   */
  const summary = computed(() => {
    const draft = rule.value
    const store = storeName(draft.store) || t('rule.say.anyStore')
    const threshold = money(draft.threshold)
    const when =
      draft.event === 'schedule'
        ? t('rule.say.schedule', { day: draft.day })
        : draft.event === 'balance'
          ? threshold
            ? t('rule.say.balance', { store, amount: threshold })
            : t('rule.say.balanceAny', { store })
          : t(draft.event === 'payment' ? 'rule.say.paymentWhen' : 'rule.say.topup', { store }) +
            part('rule.say.category', categoryName(draft.category), 'category')
    const amount = money(draft.amount)
    const then =
      draft.action === 'transfer'
        ? t('rule.say.transfer') +
          part('rule.say.transferAmount', amount, 'amount') +
          (draft.targetContact
            ? part('rule.say.transferToContact', contactName(draft.targetContact), 'name')
            : part('rule.say.transferTo', storeName(draft.target), 'target'))
        : draft.action === 'payment'
          ? t('rule.say.payment') +
            part('rule.say.paymentAmount', amount, 'amount') +
            part('rule.say.paymentFor', categoryName(draft.spend), 'category')
          : t(`rule.say.${draft.action}`) + part('rule.say.text', draft.text, 'text')
    return `${when}, ${then}${draft.asks ? t('rule.say.asks') : ''}.`
  })

  /** The wallets and categories are read: the rows and the sentence show their final names (Q67). */
  const ready = computed(() => !tree.isPending.value && !categories.isPending.value && !contacts.isPending.value)

  return { stores, events, actions, categoryChoices, days, money, summary, ready }
}

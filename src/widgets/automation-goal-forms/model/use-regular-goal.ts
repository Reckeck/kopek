import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import {
  type RegularFields,
  regularInputOf,
  templateAssetOf,
  templateToInput,
  useRegularPayment,
  useRegularPaymentSave,
} from '@/features/automation-edit'
import { byUsage, useFrequentCategory } from '@/entities/category'
import { call } from '@/shared/api/ipc'
import { useCategories, useContacts } from '@/shared/api/queries'
import { categoryKeyLabel, categoryOptions } from '@/shared/lib/categories'
import { formatMoney } from '@/shared/lib/format'
import { PLANNING_KEYS } from '@/shared/lib/planning'
import { PRESET_KEY, readPreset } from '@/shared/lib/regular-preset'
import { useSettingsStore } from '@/shared/store/settings'

import { regularName, toContactLabel } from '../lib/goal-name'

const GROUPS = { payment: ['daily', 'fixed', 'savings'], topup: ['income', 'savings'] } as const

/**
 * «Регулярный платёж или доход» (Q116): the repeat wizard's model (`useRegularPayment`, its save) under the goal form,
 * plus the human name, the category chips' choices and «Удалить» with undo.
 */
export function useRegularGoal(
  props: { automationId: () => string | null; account: () => string | null | undefined },
  saved: (id: string) => void,
) {
  const { t, locale } = useI18n()
  const route = useRoute()
  const settings = useSettingsStore()
  const queryClient = useQueryClient()
  const categories = useCategories()
  const contacts = useContacts()
  const automations = useQuery({ queryKey: ['automations'], queryFn: () => call<Automation[]>('list_automations') })
  const automation = computed(() => automations.data.value?.find((entry) => entry.id === props.automationId()) ?? null)
  const open = ref(true)
  const preset = computed(() => (props.automationId() ? null : readPreset(route.query[PRESET_KEY])))
  const view = useRegularPayment(
    open,
    () => automation.value,
    () => preset.value,
  )
  const fields = view.fields

  // A new one from the page's «Счёт: …» filter starts on that account (Q113).
  watch(
    () => [view.nodes.value.length, props.account()] as const,
    ([, account]) => {
      if (!props.automationId() && account && view.nodes.value.some((node) => node.store.id === account))
        fields.value.storeId = account
    },
    { immediate: true },
  )

  const asset = computed(() => templateAssetOf((automation.value?.template as unknown as Transaction) ?? null))
  const currency = computed(() => asset.value?.symbol ?? settings.baseCurrency)
  const usage = useFrequentCategory(() => (fields.value.draft.kind === 'topup' ? 'topup' : 'payment')).usage
  const categoryChoices = computed(() => {
    const kind = fields.value.draft.kind
    return kind === 'transfer' ? [] : byUsage(categoryOptions(categories.data.value, t, GROUPS[kind]), usage.value)
  })

  const toContact = () => {
    const draft = fields.value.draft
    const contact =
      draft.kind === 'transfer' && !draft.to ? contacts.data.value?.find((item) => item.id === draft.toContactId) : null
    return contact
      ? toContactLabel({ name: contact.name, person: contact.kind === 'person', locale: locale.value }, t)
      : ''
  }
  const label = () =>
    toContact() ||
    (fields.value.draft.category && categoryKeyLabel(fields.value.draft.category, categories.data.value, t)) ||
    t(`automationGoals.regular.kind.${fields.value.draft.kind}`)
  const amount = () => fields.value.draft.amount
  // money: plain — the name is stored text, not a figure on screen
  const sum = () => (Number(amount()) ? formatMoney(amount(), { currency: currency.value, decimals: 0 }) : '')
  const autoName = computed(() => regularName({ label: label(), sum: sum(), when: fields.value.when }, t))
  const typedName = ref<string | null>(null)
  watch(automation, (stored) => (typedName.value = stored?.name ?? preset.value?.payee ?? null), { immediate: true })
  const name = computed({
    get: () => typedName.value ?? autoName.value,
    set: (value: string) => (typedName.value = value.trim() ? value : null),
  })

  const save = useRegularPaymentSave(saved)
  function inputOf(stored: Automation | null) {
    const schedule = view.schedule.value
    if (!schedule) return null
    const template = templateToInput(
      fields.value.draft,
      fields.value.storeId,
      asset.value,
      settings.baseCurrency,
      stored?.property_id ?? '',
    )
    return { schedule, template }
  }
  function submit(event?: Event) {
    view.form.submit(() => {
      const built = inputOf(automation.value)
      if (!built) return
      const firstAt = view.dates.data.value?.[0] ?? new Date().toISOString()
      save.mutate({ automation: automation.value, fields: fields.value, ...built, name: name.value, firstAt })
    }, event)
  }

  const remove = useMutation({
    mutationFn: async (args: { id: string; restore: AutomationInput | null; name: string }) => {
      await call('delete_automation', { id: args.id })
      return args
    },
    onSuccess: () => {
      for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
    },
    meta: {
      error: 'automation.deleteFailed',
      success: (_data, vars) => t('automationGoals.deleted', { name: (vars as { name: string }).name }),
      undo: async (_data, vars) => {
        const restore = (vars as { restore: AutomationInput | null }).restore
        if (restore) await call<Automation>('create_automation', { input: restore })
        for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
      },
    },
  })
  function removeIt(done: () => void) {
    const stored = automation.value
    if (!stored) return
    const built = inputOf(stored)
    const restore = built ? restoreInput(fields.value, stored, built, name.value) : null
    remove.mutate({ id: stored.id, restore, name: name.value }, { onSuccess: done })
  }

  /** The income as a draft: the live preview of «Куда раскладывать» (T89). */
  const draft = computed(() => inputOf(automation.value)?.template ?? null)
  /** «Куда раскладывать» made a template for this income: the stored repeat links it (B14, BQ11). */
  async function linkTemplate(templateId: string) {
    const stored = automation.value
    const built = inputOf(stored)
    if (!stored || !built) return
    const input = restoreInput(fields.value, { ...stored, operation_template_id: templateId }, built, name.value)
    await call<Automation>('update_automation', { input: { id: stored.id, automation: input } })
    await queryClient.invalidateQueries({ queryKey: ['automations'] })
  }

  return {
    view,
    fields,
    automation,
    currency,
    categoryChoices,
    name,
    autoName,
    save,
    submit,
    remove,
    removeIt,
    draft,
    linkTemplate,
  }
}

function restoreInput(
  fields: RegularFields,
  stored: Automation,
  built: { schedule: Schedule; template: TransactionInput },
  name: string,
) {
  return regularInputOf(fields, built.schedule, built.template, {
    name,
    active: stored.active,
    preset: stored.preset,
    time: stored.time,
    optional: stored.optional,
    operationTemplateId: stored.operation_template_id,
  })
}

export type RegularGoalState = ReturnType<typeof useRegularGoal>

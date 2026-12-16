<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { CalendarClock, Trash2 } from 'lucide-vue-next'

import type { PendingAttachment } from '@/features/attachment-edit/@x/utility-edit'
import { call } from '@/shared/api/ipc'
import { useCategories, useContacts, useStoreTree } from '@/shared/api/queries'
import { categoryLabel } from '@/shared/lib/categories'
import { useFormValidation } from '@/shared/lib/form'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { useSettingsStore } from '@/shared/store/settings'
import { AdvancedFields } from '@/shared/ui/advanced-fields'
import { Button } from '@/shared/ui/button'
import { Combobox } from '@/shared/ui/combobox'
import { ConfirmButton } from '@/shared/ui/confirm-button'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { OptionPicker } from '@/shared/ui/option-picker'

import { emptyRentTerms, rentCurrencyDefault, rentItemInput, rentTermsErrors, rentTermsOf, type RentTermsDraft } from '../../lib/rent-terms'
import { automationLabel } from '../../model/automation-label'
import { useDeleteUtility } from '../../model/use-delete-utility'
import { useRatesFrom } from '../../model/use-rates-from'
import { useSaveRent } from '../../model/use-save-rent'
import { RatesFromField } from '../rates-from'
import { RentTermsFields } from '../rent-terms'

/**
 * «Аренда · <жильё>» (owner 07.12): the one dialog of a rented home's rent — the same block the create form asks, filled
 * with what was typed there. Under it, only when it applies: the month a changed rent holds from (Q93); «Дополнительно»
 * (the automation that pays it, the category); the past months, «Отключить» and the delete. `item: null` adds the rent
 * of a home that has none. `backdate` asks the owner of the sheets to open the item's past months.
 */
const props = defineProps<{ home: Store; item: UtilityItem | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ backdate: [item: UtilityItem] }>()
const { t } = useI18n()
const settings = useSettingsStore()

const draft = ref<RentTermsDraft>(emptyRentTerms(settings.baseCurrency))
/** The contract pages of a rent that is not saved yet; a saved one has them on its card. */
const pages = ref<PendingAttachment[]>([])
const newPages = computed({ get: () => (props.item ? undefined : pages.value), set: (next) => (pages.value = next ?? []) })
const automationId = ref('')
const category = ref('rent_mortgage')
const active = ref(true)
const items = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items'), enabled: open })
function fill() {
  const fallback = rentCurrencyDefault(items.data.value, settings.vault?.budget_currency, settings.baseCurrency)
  draft.value = rentTermsOf(props.home, props.item, fallback)
  pages.value = []
  const rent = props.item && 'housing' in props.item.kind ? props.item.kind.housing : null
  automationId.value = rent?.automation_id ?? ''
  category.value = props.item?.category ?? 'rent_mortgage'
  active.value = props.item?.active ?? true
}
// Also once the item arrives: a page opened at `?item=<id>` has the list still loading.
watch([open, () => props.item?.id], ([isOpen]) => isOpen && fill(), { immediate: true })

const form = useFormValidation(() => rentTermsErrors(draft.value), { resetOn: open })
/** The item as the form would save it. */
const input = computed<UtilityInput>(() => {
  const base = rentItemInput(props.home, draft.value, props.item)
  if (!('housing' in base.kind)) return base
  return { ...base, active: active.value, category: category.value, kind: { housing: { ...base.kind.housing, automation_id: automationId.value || null } } }
})
const trend = useQuery({
  // no placeholder: another item's months must not date this one's price
  queryKey: computed(() => ['utility-trend', props.item?.id]),
  queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId: props.item?.id }),
  enabled: computed(() => open.value && Boolean(props.item)),
})
const ratesFrom = useRatesFrom(() => props.item, () => input.value.kind, () => trend.data.value?.months, open)
const save = useSaveRent(() => (open.value = false))
const remove = useDeleteUtility(() => (open.value = false))
const send = () => save.mutate({ home: props.home, item: props.item, input: input.value, draft: draft.value, pages: pages.value, ratesFrom: ratesFrom.ratesFrom.value })
function toggleActive() {
  active.value = !active.value
  form.submit(send)
}
function backdate() {
  if (props.item) emit('backdate', props.item)
}

const automations = useQuery({ queryKey: ['automations'], queryFn: () => call<Automation[]>('list_automations'), enabled: open })
const contacts = useContacts(open)
const tree = useStoreTree(open)
const storeName = (id: string) => flattenStoreTree(tree.data.value ?? []).find((node) => node.store.id === id)?.store.name
const contactName = (id: string) => contacts.data.value?.find((contact) => contact.id === id)?.name
const automationOptions = computed(() => [
  { value: '', label: t('utilities.noAutomation') },
  ...(automations.data.value ?? [])
    .filter((entry) => entry.active || entry.id === automationId.value)
    .map((entry) => ({ value: entry.id, label: automationLabel(entry, t, storeName, contactName) })),
])
const categories = useCategories()
const categoryOptions = computed(() =>
  (categories.data.value ?? []).filter((entry) => entry.group === 'fixed').map((entry) => ({ value: entry.key, label: categoryLabel(entry, t) })),
)
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="utility"
    form-id="rent-form"
    :title="t('rentTerms.dialogTitle', { name: props.home.name })"
    :pending="save.isPending.value"
    @submit="form.submit(send, $event)"
  >
    <div class="grid gap-3" data-rent-dialog>
      <RentTermsFields v-model="draft" v-model:pages="newPages" id-prefix="rent" :error="form.error" />
      <RatesFromField v-if="props.item && ratesFrom.changed.value" :state="ratesFrom" />
      <AdvancedFields>
        <div class="grid gap-3">
          <FormField for="rent-automation" :label="t('utilityEdit.automation')" :info="t('utilityEdit.info.automation')">
            <OptionPicker id="rent-automation" v-model="automationId" :title="t('utilityEdit.automation')" :options="automationOptions" />
          </FormField>
          <FormField for="rent-category" :label="t('utilities.category')">
            <Combobox id="rent-category" v-model="category" :options="categoryOptions" :placeholder="t('utilities.category')" />
          </FormField>
        </div>
      </AdvancedFields>
      <div v-if="props.item" class="flex items-center justify-between gap-3 border-t border-border pt-2">
        <Button type="button" variant="ghost" class="px-0 text-body" data-utility-backdate-open @click="backdate">
          <CalendarClock class="size-4" />{{ t('utilityBackdate.action') }}
        </Button>
        <ConfirmButton
          :label="t('rentTerms.delete')"
          :confirm-label="t('actions.confirmDeleteNamed', { name: props.item.name })"
          :disabled="remove.isPending.value"
          data-utility-delete
          @confirm="props.item && remove.mutate(props.item.id)"
        >
          <Trash2 class="size-4" />
        </ConfirmButton>
      </div>
    </div>
    <template v-if="props.item" #footer-end>
      <Button type="button" variant="outline" :disabled="save.isPending.value" data-rent-toggle-active @click="toggleActive">
        {{ active ? t('utilitiesScreen.item.deactivate') : t('utilitiesScreen.item.activate') }}
      </Button>
    </template>
  </FormDialog>
</template>

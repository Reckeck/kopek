<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { CurrencyPicker, currencyName } from '@/entities/currency'
import { required, useFormValidation } from '@/shared/lib/form'
import { currencySymbol } from '@/shared/lib/format'
import { getSubTypeIcon } from '@/shared/lib/store-icons'
import { useSettingsStore } from '@/shared/store/settings'
import { Button } from '@/shared/ui/button'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'

import { type SubAccountDraft, subAccountInput, takesCurrency } from '../lib/sub-account'
import { useSubAccountCreate } from '../model/use-subaccount-create'

/**
 * «Новый субсчёт» from «Субсчета · Новый» of the account page (board 386151) and its «Ещё»: the name, the template
 * (`sub_type`) the wallet's kind offers and, for a money template, its currency (the binding). No board draws the form
 * itself, so it is the short form of «Новый счёт» (388875) with these three rows. The sub-account appears in the card.
 */
const props = defineProps<{ parent: Store; templates: SubTypeInfo[] }>()
const open = defineModel<boolean>('open', { required: true })
const { t, locale } = useI18n()
const settings = useSettingsStore()

const draft = ref<SubAccountDraft>({ name: '', subType: '', currency: settings.baseCurrency })
watch(open, (now) => {
  if (now) draft.value = { name: '', subType: props.templates[0]?.sub_type ?? '', currency: settings.baseCurrency }
})
const template = computed(() => props.templates.find((entry) => entry.sub_type === draft.value.subType))
const options = computed(() =>
  props.templates.map((entry) => ({ value: entry.sub_type, label: t(`subType.${entry.sub_type}`), icon: getSubTypeIcon(entry.sub_type) })),
)
const subType = computed({
  get: () => draft.value.subType,
  set: (value: string) => (draft.value.subType = value as SubType),
})
const currencyLabel = computed(() => {
  const name = currencyName(draft.value.currency, locale.value)
  return name.charAt(0).toUpperCase() + name.slice(1)
})

const form = useFormValidation(
  () => ({
    name: required(draft.value.name.trim()),
    subType: template.value ? null : t('subAccount.pickTemplate'),
  }),
  { resetOn: open },
)
const create = useSubAccountCreate(() => (open.value = false))
function save() {
  if (template.value) create.mutate(subAccountInput(props.parent, draft.value, template.value))
}
const ROW = 'flex min-h-13 w-full items-center justify-between gap-3 border-b border-border text-body'
const QUIET = 'focus-visible:border-foreground focus-visible:ring-0 focus-visible:ring-offset-0'
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="new-sub-account"
    form-id="new-sub-account"
    size="sm"
    :title="t('subAccount.title')"
    :description="t('subAccount.in', { name: props.parent.name })"
    :submit-label="t('subAccount.create')"
    :pending="create.isPending.value"
    phone-submit-only
    @submit="form.submit(save, $event)"
  >
    <div class="grid gap-3" data-new-sub-account>
      <FormField for="new-sub-account-name" :label="t('subAccount.name')" required :error="form.error('name')">
        <Input
          id="new-sub-account-name"
          v-model="draft.name"
          autocomplete="off"
          :placeholder="draft.subType ? t(`subType.${draft.subType}`) : ''"
          :class="QUIET"
        />
      </FormField>
      <div class="grid">
        <OptionPicker
          v-model="subType"
          variant="row"
          :class="ROW"
          :label="t('subAccount.template')"
          :title="t('subAccount.template')"
          :options="options"
          :invalid="Boolean(form.error('subType'))"
          data-new-sub-account-template
        />
        <p v-if="form.error('subType')" class="pt-1 text-xs text-destructive" role="alert">{{ form.error('subType') }}</p>
        <CurrencyPicker v-if="takesCurrency(template)" v-model="draft.currency" label="" :kinds="['fiat']">
          <template #trigger="{ open: openPicker }">
            <Button
              type="button"
              variant="ghost"
              :class="[ROW, 'h-auto rounded-none px-0 font-normal hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent']"
              data-new-sub-account-currency
              @click="openPicker"
            >
              <span class="text-muted-foreground">{{ t('subAccount.currency') }}</span>
              <span class="ml-auto inline-flex min-w-0 items-center gap-1 font-medium">
                <span class="truncate">{{ currencySymbol(draft.currency) }} {{ currencyLabel }}</span>
                <ChevronRight class="size-4 shrink-0 text-tertiary" />
              </span>
            </Button>
          </template>
        </CurrencyPicker>
      </div>
    </div>
  </FormDialog>
</template>

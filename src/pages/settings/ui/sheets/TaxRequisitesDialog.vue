<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useUpdateTaxSettings } from '@/features/tax-settings-edit'
import { useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

/**
 * «Мои реквизиты» (board «My requisites»): who issues the documents and the bank, as the documents and the 1C
 * statement print them. ИНН and ОГРНИП are checked as the core checks them. Signing, the logo and numbering are the
 * documents' settings (ADR 08, T148); the bank is typed here until an account carries its own details.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ view: TaxSettingsView }>()
const { t } = useI18n()
const update = useUpdateTaxSettings()

const draft = ref<Requisites>(structuredClone(props.view.settings.requisites))
watch(open, (now) => {
  if (now) draft.value = structuredClone(props.view.settings.requisites)
})
const digits = (value: string, lengths: number[], key: string) => {
  const text = value.trim()
  return !text || (/^\d+$/.test(text) && lengths.includes(text.length)) ? null : t(key)
}
const form = useFormValidation(
  computed(() => ({
    inn: digits(draft.value.inn, [10, 12], 'taxSettings.requisitesSheet.innInvalid'),
    ogrnip: digits(draft.value.ogrnip, [15], 'taxSettings.requisitesSheet.ogrnipInvalid'),
  })),
  { resetOn: open },
)
const own = [
  { key: 'name', label: 'taxSettings.requisitesSheet.name' },
  { key: 'full_name', label: 'taxSettings.requisitesSheet.fullName' },
  { key: 'inn', label: 'taxSettings.requisitesSheet.inn', numeric: true },
  { key: 'ogrnip', label: 'taxSettings.requisitesSheet.ogrnip', numeric: true },
  { key: 'address', label: 'taxSettings.requisitesSheet.address' },
] as const
const bank = [
  { key: 'account', label: 'taxSettings.requisitesSheet.account' },
  { key: 'bank', label: 'taxSettings.requisitesSheet.bankName' },
  { key: 'bik', label: 'taxSettings.requisitesSheet.bik' },
  { key: 'corr_account', label: 'taxSettings.requisitesSheet.corr' },
] as const

function save() {
  const trimmed = (text: string) => text.trim()
  const requisites: Requisites = {
    ...draft.value,
    name: trimmed(draft.value.name),
    full_name: trimmed(draft.value.full_name),
    inn: trimmed(draft.value.inn),
    ogrnip: trimmed(draft.value.ogrnip),
    address: trimmed(draft.value.address),
  }
  update.mutate({ requisites }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('taxSettings.requisitesSheet.title')" size="sheet" plain overlay="settings-tax-requisites">
    <form
      id="settings-tax-requisites-form"
      class="grid gap-4"
      novalidate
      data-settings-tax-requisites
      @submit.prevent="form.submit(save, $event)"
    >
      <h3 class="text-base font-medium">{{ t('taxSettings.requisitesSheet.who') }}</h3>
      <FormField
        v-for="field in own"
        :key="field.key"
        :for="`tax-requisites-${field.key}`"
        :label="t(field.label)"
        :error="field.key === 'inn' || field.key === 'ogrnip' ? form.error(field.key) : undefined"
      >
        <Input
          :id="`tax-requisites-${field.key}`"
          v-model="draft[field.key]"
          :inputmode="'numeric' in field ? 'numeric' : undefined"
          autocomplete="off"
        />
      </FormField>
      <h3 class="text-base font-medium">{{ t('taxSettings.requisitesSheet.bank') }}</h3>
      <FormField v-for="field in bank" :key="field.key" :for="`tax-requisites-bank-${field.key}`" :label="t(field.label)">
        <Input :id="`tax-requisites-bank-${field.key}`" v-model="draft.bank[field.key]" autocomplete="off" />
      </FormField>
      <p class="text-xs text-muted-foreground">{{ t('taxSettings.requisitesSheet.note') }}</p>
      <Button type="submit" size="lg" class="w-full" :loading="update.isPending.value">
        {{ t('taxSettings.requisitesSheet.save') }}
      </Button>
    </form>
  </Dialog>
</template>

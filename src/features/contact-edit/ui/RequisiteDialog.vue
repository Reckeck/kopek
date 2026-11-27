<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { CurrencyPicker } from '@/entities/currency'
import { required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { requisiteFrom } from '../lib/contact-draft'

/**
 * One requisite of a contact (a row or «+ Реквизит» of board 848944): the number, address or link — its kind is found
 * from the text, as the board's hint says — a name («Тинькофф») and the currency. «Удалить» takes it off the contact.
 * The boards draw no form of its own: it is the project's plain form dialog.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ account: ContactAccount | null }>()
const emit = defineEmits<{ save: [account: ContactAccount]; remove: [] }>()
const { t } = useI18n()

const value = ref('')
const label = ref('')
const currency = ref('')
watch(open, (now) => {
  if (!now) return
  value.value = props.account?.value ?? ''
  label.value = props.account?.label ?? ''
  currency.value = (props.account?.currency ?? '').toUpperCase()
})
const found = computed(() => requisiteFrom(value.value))
const kindHint = computed(() => (value.value.trim() ? t(`detailKind.${found.value.kind}`) : t('contactEditor.requisite.valueHint')))

const form = useFormValidation(() => ({ value: required(value.value) }), { resetOn: open })
function submit(event: Event) {
  form.submit(() => {
    const next = requisiteFrom(value.value, label.value, currency.value ? currency.value.toLowerCase() : null)
    emit('save', { ...next, id: props.account?.id ?? '', group: props.account?.group ?? null })
    open.value = false
  }, event)
}
function remove() {
  emit('remove')
  open.value = false
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    form-id="contact-requisite-form"
    :title="t('contactEditor.requisite.title')"
    :submit-label="t('contactEditor.requisite.done')"
    overlay="contact-requisite"
    phone-submit-only
    @submit="submit"
  >
    <FormField for="contact-requisite-value" :label="t('contactEditor.requisite.value')" required :error="form.error('value')" :hint="kindHint">
      <Input id="contact-requisite-value" v-model="value" autocomplete="off" data-requisite-value />
    </FormField>
    <FormField for="contact-requisite-label" :label="t('contactEditor.requisite.label')">
      <Input id="contact-requisite-label" v-model="label" :placeholder="t('contactEditor.requisite.labelPlaceholder')" />
    </FormField>
    <CurrencyPicker id="contact-requisite-currency" v-model="currency" :label="t('contactEditor.requisite.currency')" allow-empty />
    <template v-if="props.account" #footer-start>
      <Button type="button" variant="outline" class="text-destructive hover:text-destructive" data-requisite-remove @click="remove">
        {{ t('contactEditor.requisite.remove') }}
      </Button>
    </template>
  </FormDialog>
</template>

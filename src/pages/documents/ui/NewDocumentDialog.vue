<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { CurrencyPicker } from '@/entities/currency'
import { ContactPicker } from '@/features/contact-select'
import { useCreateDocument } from '@/features/document-edit'
import { required, useFormValidation } from '@/shared/lib/form'
import { localDate } from '@/shared/lib/planning'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

/** «Новый документ»: kind, client and currency; the draft opens in its editor (T145). */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ contactId?: string }>()
const { t } = useI18n()
const router = useRouter()
const kind = ref<DocumentKind>('invoice')
const contact = ref('')
const currency = ref('RUB')
watch(open, (isOpen) => {
  if (!isOpen) return
  kind.value = 'invoice'
  contact.value = props.contactId ?? ''
})
const form = useFormValidation(() => ({ contact: required(contact.value) }), { resetOn: open })
const create = useCreateDocument((doc) => {
  open.value = false
  void router.push({ name: 'document', params: { id: doc.id } })
})
const submit = () =>
  create.mutate({
    kind: kind.value,
    contact_id: contact.value,
    date: localDate(new Date()),
    currency: currency.value.toLowerCase(),
    language: '',
    lines: [],
    template: { id: '', version: 0 },
    note: '',
  })
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="document-new"
    :title="t('documents.new')"
    size="sm"
    form-id="document-new-form"
    :submit-label="t('documents.create')"
    :pending="create.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-document-new>
      <ToggleGroup v-model="kind" type="single" variant="segmented" :spacing="1" class="w-full">
        <ToggleGroupItem v-for="value in ['invoice', 'act', 'contract'] as const" :key="value" :value="value" class="flex-1" :data-document-new-kind="value">
          {{ t(`documents.kind.${value}`) }}
        </ToggleGroupItem>
      </ToggleGroup>
      <FormField for="document-new-client" :label="t('documents.client')" required :error="form.error('contact')">
        <ContactPicker id="document-new-client" v-model="contact" required />
      </FormField>
      <CurrencyPicker v-model="currency" :label="t('documents.currency')" :kinds="['fiat']" />
    </div>
  </FormDialog>
</template>

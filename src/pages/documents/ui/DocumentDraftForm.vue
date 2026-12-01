<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { CurrencyPicker } from '@/entities/currency'
import { ContactPicker } from '@/features/contact-select'
import {
  type DocumentDraft,
  DocumentLinesEditor,
  draftError,
  draftOf,
  inputOf,
  useIssueDocument,
  useUpdateDocument,
} from '@/features/document-edit'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { OptionPicker } from '@/shared/ui/option-picker'


/**
 * A draft of a document (T145, boards «Invoice editor»): client, dates, currency and lines; «Сохранить» keeps the
 * draft, «Выставить» saves it and gives it a number in the chosen series (the pack). The pack's check sits above.
 */
const props = defineProps<{ doc: BusinessDocument; packs: DocumentPack[]; missing: number }>()
const series = defineModel<string>('series', { required: true })
const { t } = useI18n()
const draft = ref<DocumentDraft>(draftOf(props.doc))
watch(
  () => props.doc.id,
  () => {
    draft.value = draftOf(props.doc)
  },
)
const error = ref<string | null>(null)
const tried = ref(false)
const update = useUpdateDocument()
const issue = useIssueDocument()
const packOptions = computed(() => props.packs.map((pack) => ({ value: pack.id, label: t(`documents.pack.${pack.id}`) })))

function valid(): boolean {
  tried.value = true
  error.value = draftError(draft.value)
  return !error.value && Boolean(draft.value.contactId)
}
async function save() {
  if (!valid()) return
  await update.mutateAsync({ id: props.doc.id, input: inputOf(draft.value, props.doc) })
}
async function issueNow() {
  if (!valid()) return
  await update.mutateAsync({ id: props.doc.id, input: inputOf(draft.value, props.doc) })
  issue.mutate({ id: props.doc.id, series: series.value })
}
</script>

<template>
  <Card class="grid gap-4 p-4" data-document-draft>
    <FormField for="document-client" :label="t('documents.client')" required :error="tried && !draft.contactId ? t('documents.chooseClient') : undefined">
      <ContactPicker id="document-client" v-model="draft.contactId" required />
    </FormField>
    <div class="grid grid-cols-2 gap-3">
      <FormField for="document-date" :label="t('documents.date')" required>
        <DateTimePicker id="document-date" v-model="draft.date" required />
      </FormField>
      <FormField v-if="draft.kind === 'invoice'" for="document-due" :label="t('documents.due')">
        <DateTimePicker id="document-due" v-model="draft.dueAt" :min="draft.date" />
      </FormField>
    </div>
    <div class="grid grid-cols-2 gap-3">
      <CurrencyPicker v-model="draft.currency" :label="t('documents.currency')" :kinds="['fiat']" />
      <FormField for="document-series" :label="t('documents.series')">
        <OptionPicker id="document-series" v-model="series" :title="t('documents.series')" :options="packOptions" data-document-series />
      </FormField>
    </div>
    <DocumentLinesEditor v-if="draft.kind !== 'contract'" v-model="draft.lines" />
    <p v-if="error" class="text-sm text-destructive" role="alert" data-document-error>{{ t(error) }}</p>
    <p v-if="props.missing" class="text-sm text-warning" data-document-missing>{{ t('documents.missingFields', { count: props.missing }) }}</p>
    <div class="grid grid-cols-2 gap-2" data-button-row>
      <Button variant="outline" class="h-11" :loading="update.isPending.value" data-document-save @click="save">{{ t('documents.save') }}</Button>
      <Button class="h-11" :loading="issue.isPending.value" data-document-issue data-tour="document-issue" @click="issueNow">{{ t('documents.issue') }}</Button>
    </div>
  </Card>
</template>

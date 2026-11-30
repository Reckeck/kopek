<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { Ban, FileCheck, Send } from 'lucide-vue-next'

import { needsAct, useDocumentCheck, useDocumentPacks, useDocumentSheet, useDocuments } from '@/entities/document'
import { useActFromInvoice } from '@/features/document-act'
import { useCancelDocument } from '@/features/document-edit'
import { DocumentScan } from '@/features/document-scan'
import { DocumentShareSheet } from '@/features/document-share'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Button } from '@/shared/ui/button'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import DocumentDraftForm from './DocumentDraftForm.vue'
import DocumentSheetView from './DocumentSheetView.vue'

/**
 * One document (T145; boards «Invoice editor», «Invoice — preview», «Act from invoice», «Share sheet»): a draft is
 * edited and issued in a series; an issued one shows its sheet, is sent as a PDF, gets its signed scan, makes its act
 * when paid, or is cancelled.
 */
const { t } = useI18n()
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const list = useDocuments()
const doc = computed(() => (list.data.value ?? []).find((item) => item.id === id.value) ?? null)
const packs = useDocumentPacks()
const series = ref('ru')
watch(doc, (value) => {
  if (value?.issue) series.value = value.issue.series
})
const sheet = useDocumentSheet(id, series)
const check = useDocumentCheck(id, series)
const missing = computed(() => {
  const found = check.data.value
  return found ? found.missing.length + Number(found.no_term) : 0
})
const title = computed(() =>
  doc.value ? `${t(`documents.kind.${doc.value.kind}`)} ${doc.value.issue?.number ?? t('documents.draft')}` : t('documents.title'),
)
useScreenTitle(() => title.value)
const shareOpen = ref(false)
const act = useActFromInvoice()
const cancel = useCancelDocument()
const offerAct = computed(() => (doc.value ? needsAct(doc.value, list.data.value ?? []) : false))
const cancellable = computed(() => doc.value?.state === 'issued' || doc.value?.state === 'partly_paid')
</script>

<template>
  <PageColumn data-document-page>
    <SectionState :loading="list.isPending.value" :error="list.error.value" :empty="!doc" :empty-title="t('documents.gone')" :rows="3" @retry="list.refetch()">
      <template v-if="doc">
        <DocumentDraftForm v-if="doc.state === 'draft'" v-model:series="series" :doc="doc" :packs="packs.data.value ?? []" :missing="missing" />
        <DocumentSheetView v-if="sheet.data.value" :doc="doc" :sheet="sheet.data.value" />
        <div v-if="doc.state !== 'draft'" class="grid grid-cols-2 gap-2" data-button-row>
          <Button class="h-11" data-document-share-open data-tour="document-share" @click="shareOpen = true"><Send class="size-4" />{{ t('documents.share') }}</Button>
          <Button v-if="offerAct" variant="outline" class="h-11" :loading="act.isPending.value" data-document-act @click="act.mutate(doc.id)">
            <FileCheck class="size-4" />{{ t('documents.makeAct') }}
          </Button>
          <Button v-if="cancellable" variant="outline" class="h-11" :loading="cancel.isPending.value" data-document-cancel @click="cancel.mutate(doc.id)">
            <Ban class="size-4" />{{ t('documents.cancel') }}
          </Button>
        </div>
        <DocumentScan v-if="doc.state !== 'draft'" :document-id="doc.id" />
        <DocumentShareSheet v-model:open="shareOpen" :doc="doc" :pack="series" />
      </template>
    </SectionState>
  </PageColumn>
</template>

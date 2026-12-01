<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { Plus } from 'lucide-vue-next'

import {
  DOCUMENT_FILTERS,
  type DocumentFilter,
  documentStatus,
  filterDocuments,
  needsAct,
  useDocuments,
} from '@/entities/document'
import { useActFromInvoice } from '@/features/document-act'
import { useContacts } from '@/shared/api/queries'
import { localDate } from '@/shared/lib/planning'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import DocumentRow from './DocumentRow.vue'
import NewDocumentDialog from './NewDocumentDialog.vue'

/**
 * «Документы» (spec redesign-b v3.6, ADR 08; boards «Документы: счёт, акт, договор»): invoices, acts and contracts
 * newest first, their state («Просрочен» read from the term), and «Сформировать акт» on a paid invoice.
 */
const { t } = useI18n()
useScreenTitle(() => t('documents.title'))
const list = useDocuments()
const contacts = useContacts()
const names = computed(() => new Map((contacts.data.value ?? []).map((contact) => [contact.id, contact.name])))
const today = localDate(new Date())
const filter = ref<DocumentFilter>('all')
const all = computed(() => list.data.value ?? [])
const route = useRoute()
/** `?contact=<id>` from a contact's page: only that counterparty's documents. */
const contactId = computed(() => (typeof route.query.contact === 'string' ? route.query.contact : ''))
const shown = computed(() =>
  filterDocuments(all.value, filter.value, today).filter((doc) => !contactId.value || doc.contact_id === contactId.value),
)
const act = useActFromInvoice()
const newOpen = ref(false)

function pickFilter(value: unknown) {
  if (typeof value === 'string' && DOCUMENT_FILTERS.includes(value as DocumentFilter)) filter.value = value as DocumentFilter
}
</script>

<template>
  <PageColumn data-documents-page>
    <ToggleGroup
      type="single"
      variant="chip"
      :spacing="2"
      class="flex-wrap justify-start"
      :aria-label="t('documents.filter')"
      :model-value="filter"
      data-tour="documents-filter"
      @update:model-value="pickFilter"
    >
      <ToggleGroupItem v-for="value in DOCUMENT_FILTERS" :key="value" :value="value" class="h-10 px-4 text-sm" :data-documents-filter="value">
        {{ t(`documents.filters.${value}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <SectionState
      :loading="list.isPending.value"
      :error="list.error.value"
      :empty="!shown.length"
      :empty-title="t('documents.empty')"
      :empty-description="t('documents.emptyHint')"
      :rows="3"
      @retry="list.refetch()"
    >
      <Card flush class="px-4 pt-1" data-documents-list>
        <ul class="divide-y divide-border">
          <DocumentRow
            v-for="doc in shown"
            :key="doc.id"
            :doc="doc"
            :status="documentStatus(doc, today)"
            :client="names.get(doc.contact_id) ?? doc.issue?.client.name ?? '…'"
            :offer-act="needsAct(doc, all)"
            @act="act.mutate(doc.id)"
          />
        </ul>
      </Card>
    </SectionState>
    <div class="grid grid-cols-2 gap-2" data-button-row>
      <Button as-child variant="outline" class="h-11">
        <RouterLink :to="{ name: 'document-templates' }" data-documents-templates>{{ t('docTemplates.title') }}</RouterLink>
      </Button>
      <Button class="h-11" data-documents-new data-tour="documents-new" @click="newOpen = true"><Plus class="size-4" />{{ t('documents.new') }}</Button>
    </div>
    <NewDocumentDialog v-model:open="newOpen" :contact-id="contactId || undefined" />
  </PageColumn>
</template>

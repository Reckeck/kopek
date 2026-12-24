<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronRight, Clock, Info } from 'lucide-vue-next'
import { useRoute } from 'vue-router'

import { ContactEditor } from '@/features/contact-edit'
import { useContacts } from '@/shared/api/queries'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { EmptyState } from '@/shared/ui/empty-state'
import { IconBadge } from '@/shared/ui/icon-badge'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { changedLine, spanTitle } from './lib/changed-label'
import { type RequisitesEntry, longDay, requisitesHistory } from './lib/requisites-history'
import PeopleCardHeader from './ui/PeopleCardHeader.vue'
import RequisitesSnapshotDialog from './ui/RequisitesSnapshotDialog.vue'

/**
 * «История реквизитов» (board 861206 / 1016299): a company's requisites version by version, newest first — the span
 * and what changed; a row shows what a document of that time carries. «Изменить реквизиты» opens the editor (a change
 * becomes a new dated version: the past is never rewritten). «Документы на старых реквизитах» come with documents.
 */
const { t, locale } = useI18n()
const route = useRoute()
const contacts = useContacts()
const contact = computed(() => (contacts.data.value ?? []).find((entry) => entry.id === route.params.id) ?? null)
const entries = computed(() =>
  contact.value?.kind === 'company' && contact.value.company ? requisitesHistory(contact.value.name, contact.value.company) : [],
)
const day = (value: string) => longDay(value, locale.value)
const editing = ref(false)
const picked = ref<RequisitesEntry | null>(null)
const snapshotOpen = ref(false)
/** The day a version speaks for: its first day, or (from the start) its last. */
const pickedDay = computed(() => picked.value?.from ?? picked.value?.until ?? new Date().toISOString().slice(0, 10))
function show(entry: RequisitesEntry) {
  picked.value = entry
  snapshotOpen.value = true
}
</script>

<template>
  <PageColumn data-requisites-history>
    <SectionState :loading="contacts.isPending.value" :error="contacts.error.value" :rows="3" @retry="contacts.refetch()">
      <Card v-if="entries.length" flush class="overflow-hidden" data-tour="requisites-history">
        <PeopleCardHeader :title="t('requisitesHistory.of', { name: contact?.name ?? '' })" />
        <div class="divide-y divide-border">
          <Button
            v-for="(entry, index) in entries"
            :key="index"
            variant="ghost"
            size="block"
            class="flex h-auto w-full items-center gap-3 rounded-none px-4 py-3 text-left font-normal"
            :data-requisites-version="index"
            @click="show(entry)"
          >
            <IconBadge :icon="entry.current ? Check : Clock" size="row" />
            <span class="grid min-w-0 flex-1">
              <span class="truncate text-base font-medium">{{ spanTitle(entry, t, day) }}</span>
              <span class="truncate text-sm text-muted-foreground">{{ changedLine(entry, t) }}</span>
            </span>
            <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
          </Button>
        </div>
      </Card>
      <EmptyState v-else :title="t('requisitesHistory.empty')" :description="t('requisitesHistory.emptyHint')" />
    </SectionState>
    <Alert variant="muted" class="flex items-start gap-3">
      <Info class="mt-0.5 size-4 shrink-0" />
      <AlertDescription>{{ t('requisitesHistory.note') }}</AlertDescription>
    </Alert>
    <div v-if="contact?.kind === 'company'" class="flex items-center justify-between gap-3">
      <p class="min-w-0 text-xs text-muted-foreground">{{ t('requisitesHistory.footnote') }}</p>
      <Button variant="outline" class="shrink-0 bg-card" data-requisites-edit @click="editing = true">{{ t('requisitesHistory.edit') }}</Button>
    </div>
    <RequisitesSnapshotDialog
      v-model:open="snapshotOpen"
      :contact-id="contact?.id ?? ''"
      :date="pickedDay"
      :title="picked ? spanTitle(picked, t, day) : ''"
    />
    <ContactEditor v-model:open="editing" :contact="contact" />
  </PageColumn>
</template>

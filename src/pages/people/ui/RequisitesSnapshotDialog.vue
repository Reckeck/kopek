<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useContactRequisitesAt } from '@/shared/api/contact-queries'
import { Dialog } from '@/shared/ui/dialog'
import { Skeleton } from '@/shared/ui/skeleton'

import { companyFacts } from '../lib/company-facts'

/**
 * One version of a company's requisites (board 861206 › a row): what a document issued on `date` carries
 * (`get_contact_requisites_at`) — the name, then the requisites line by line.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ contactId: string; date: string; title: string }>()
const { t, locale } = useI18n()
const snapshot = useContactRequisitesAt(
  () => props.contactId,
  () => (open.value ? props.date : ''),
)
const facts = computed(() => (snapshot.data.value ? companyFacts(snapshot.data.value.requisites, t, locale.value) : []))
</script>

<template>
  <Dialog v-model:open="open" size="sheet" overlay="requisites-snapshot" :title="props.title">
    <div class="grid gap-1" data-requisites-snapshot>
      <p class="text-sm font-medium">
        <Skeleton v-if="snapshot.isPending.value" class="h-5 w-40" />
        <template v-else>{{ snapshot.data.value?.name ?? '' }}</template>
      </p>
      <ul class="[&>li:last-child]:border-b-0">
        <li v-for="fact in facts" :key="fact.key" class="flex min-h-11 items-center justify-between gap-3 border-b border-border py-2.5 text-sm">
          <span class="shrink-0 text-muted-foreground">{{ fact.label }}</span>
          <span class="min-w-0 truncate text-right font-medium">{{ fact.value }}</span>
        </li>
      </ul>
    </div>
  </Dialog>
</template>

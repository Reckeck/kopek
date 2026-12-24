<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { FileCheck, FileSignature, FileText } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { type DocumentStatus, documentTotal } from '@/entities/document'
import { formatDayMonthShort } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * One document (boards «Документы: счёт, акт, договор»): kind, number or «Черновик», client and date, the total and
 * its state; a paid invoice without an act offers «Сформировать акт» beside the total (under the text on a phone).
 */
const props = defineProps<{ doc: BusinessDocument; status: DocumentStatus; client: string; offerAct: boolean }>()
const emit = defineEmits<{ act: [] }>()
const { t } = useI18n()

const ICONS = { invoice: FileText, act: FileCheck, contract: FileSignature, addendum: FileSignature, own: FileText } as const
const TONE = {
  draft: 'outline',
  issued: 'secondary',
  overdue: 'destructive',
  partly_paid: 'warning',
  paid: 'success',
  cancelled: 'outline',
} as const
const title = computed(() =>
  [t(`documents.kind.${props.doc.kind}`), props.doc.issue?.number ?? t('documents.draft')].join(' '),
)
const subtitle = computed(() => [props.client, formatDayMonthShort(props.doc.date)].join(' · '))
</script>

<template>
  <li class="flex flex-wrap items-center gap-x-3 gap-y-2 py-3" :data-document-row="props.doc.id" :data-document-status="props.status">
    <IconBadge :icon="ICONS[props.doc.kind]" size="md" />
    <span class="grid min-w-0 flex-1 gap-0.5">
      <RouterLink :to="{ name: 'document', params: { id: props.doc.id } }" class="truncate font-medium hover:underline" data-document-open>{{ title }}</RouterLink>
      <span class="truncate text-sm text-muted-foreground">{{ subtitle }}</span>
    </span>
    <!-- A phone has no room beside the total: the act goes under the text there. -->
    <span v-if="props.offerAct" class="flex shrink-0 max-sm:order-last max-sm:basis-full max-sm:pl-13" data-button-row>
      <Button size="sm" variant="outline" data-document-act data-tour="documents-act" @click="emit('act')">
        <FileCheck class="size-4" />{{ t('documents.makeAct') }}
      </Button>
    </span>
    <span class="grid shrink-0 justify-items-end gap-1">
      <Money v-if="props.doc.kind !== 'contract'" :amount="documentTotal(props.doc)" :currency="props.doc.currency" />
      <Badge :variant="TONE[props.status]">{{ t(`documents.status.${props.status}`) }}</Badge>
    </span>
  </li>
</template>

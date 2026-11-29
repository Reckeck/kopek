<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import type { TransactionsExportButtonProps } from './report-export.types'
import TransactionsExportDialog from './TransactionsExportDialog.vue'

/**
 * `Экспорт` of the operations list, or «Сохранить как отчёт» under a result (`report`, board 409005):
 * opens the sheet of board 374518 on the list's own filter. `label` names it otherwise («Сохранить выписку», board 442759).
 */
const props = defineProps<TransactionsExportButtonProps & { conditions?: string; report?: boolean; label?: string }>()
const { t } = useI18n()
const open = ref(false)
const conditions = computed(() => props.conditions ?? '')
</script>

<template>
  <Button
    :variant="props.report ? 'outline' : 'ghost'"
    :class="props.report ? 'h-11 gap-2 rounded-md border-border-strong bg-card px-4 text-base' : 'h-9 shrink-0 gap-2 px-3.5 font-medium'"
    data-tx-export
    @click="open = true"
  >
    <Download class="size-5" />
    {{ props.label ?? (props.report ? t('export.asReport') : t('report.export')) }}
  </Button>
  <TransactionsExportDialog v-model:open="open" :filter="props.filter" :count="props.count" :conditions="conditions" />
</template>

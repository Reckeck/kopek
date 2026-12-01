<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation } from '@tanstack/vue-query'
import { Download } from 'lucide-vue-next'

import { call, isTauri } from '@/shared/api/ipc'
import { pluralForm } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'
import { SwitchRow } from '@/shared/ui/switch-row'

import type { ExportFormat } from './report-export.types'

/**
 * «Экспорт» (board 374518): what is on screen goes out — the sheet names the count and the filter,
 * then the kinds of file as rows with a radio, «Сохранить файл». The Excel book and the print report
 * have no writer yet: they are shown and cannot be picked. «Приложить файлы операций» packs the list and the
 * operations' files into a ZIP.
 */
const props = defineProps<{ filter: TxFilter; count: number; conditions: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t, locale } = useI18n()

const format = ref<ExportFormat>('operations')
/** «Приложить файлы операций»: the list and the operations' files in one ZIP (board 374518). */
const withFiles = ref(false)
const formats = computed(() => [
  { value: 'operations' as const, title: t('export.operations'), hint: t('export.operationsHint') },
  { value: 'categories' as const, title: t('export.categories'), hint: 'CSV' },
  { value: 'xlsx' as const, title: t('export.xlsx'), hint: t('export.xlsxHint'), disabled: true },
  { value: 'pdf' as const, title: t('export.pdf'), hint: 'PDF', disabled: true },
])
const intro = computed(() => {
  const count = t(`export.count.${pluralForm(props.count, locale.value)}`, { count: props.count })
  return props.conditions ? t('export.introFiltered', { count, conditions: props.conditions }) : t('export.intro', { count })
})

/** The summary counts whole months: the filter's days are read as their months. */
const reportFilter = computed<ReportFilter>(() => ({
  scope: props.filter.scope,
  from: props.filter.from?.slice(0, 7) ?? null,
  to: props.filter.to?.slice(0, 7) ?? null,
  year: null,
  currency: null,
  real_terms: false,
}))
/** The save dialog and the file write happen in Rust: the webview cannot download. */
const save = useMutation({
  mutationFn: (what: ExportFormat) =>
    what === 'operations'
      ? call<string | null>(withFiles.value ? 'export_transactions_zip' : 'export_transactions_csv', { filter: props.filter })
      : call<string | null>('export_report_csv', { kind: 'categories', filter: reportFilter.value }),
  onSuccess: (path) => {
    if (path) open.value = false
  },
  meta: {
    error: 'report.exportFailed',
    success: (data) => (data ? { text: t('report.exported'), description: data as string } : ''),
  },
})
</script>

<template>
  <Dialog :open="open" :title="t('report.export')" overlay="tx-export" plain @update:open="open = $event">
    <p class="pb-1 text-sm text-muted-foreground" data-export-intro>{{ intro }}</p>
    <RadioGroup v-model="format" class="gap-0">
      <Label
        v-for="item in formats"
        :key="item.value"
        :for="`tx-export-${item.value}`"
        :class="item.disabled ? 'cursor-default opacity-60' : 'cursor-pointer'"
        class="flex min-h-16 items-center justify-between gap-3 border-b border-border py-2.5 font-normal last:border-b-0"
      >
        <span class="grid min-w-0 gap-0.5">
          <span class="text-base font-medium">{{ item.title }}</span>
          <span class="text-sm text-muted-foreground">{{ item.hint }}</span>
        </span>
        <RadioGroupItem :id="`tx-export-${item.value}`" :value="item.value" :disabled="item.disabled" class="size-6 disabled:opacity-100" />
      </Label>
    </RadioGroup>
    <SwitchRow
      id="tx-export-files"
      v-model="withFiles"
      plain
      class="border-t border-border py-2"
      :disabled="format !== 'operations'"
      :label="t('export.withFiles')"
      :hint="t('export.withFilesHint')"
      label-class="text-base font-medium"
      data-export-files
    />
    <template #footer>
      <div class="grid w-full gap-2">
        <Button class="h-12 w-full gap-2 text-base" :disabled="!isTauri" :loading="save.isPending.value" data-export-save @click="save.mutate(format)">
          <Download class="size-5" />{{ t('export.save') }}
        </Button>
        <!-- Outside the desktop app the reason is said in words, not only in a tooltip. -->
        <p v-if="!isTauri" class="text-center text-xs text-muted-foreground">{{ t('report.exportDesktopOnly') }}</p>
      </div>
    </template>
  </Dialog>
</template>

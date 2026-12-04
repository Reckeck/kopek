<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Info } from 'lucide-vue-next'

import { usePersonalTaxes } from '@/features/tax-export'
import { useTaxSettings } from '@/features/tax-settings-edit'
import { copyText } from '@/shared/lib/clipboard'
import { formatDayMonth } from '@/shared/lib/format'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { EmptyState } from '@/shared/ui/empty-state'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { foreignReportCsv, reportYear } from '../lib/foreign-report'
import ForeignAccountCard from './personal/ForeignAccountCard.vue'
import YearChips from './personal/YearChips.vue'
import TaxCardHead from './TaxCardHead.vue'
import { Scroller } from '@/shared/ui/scroller'

/**
 * «Зарубежные счета» (board «Tax export — foreign accounts», T134, v35-q7): each foreign account's movement of the year
 * in its own currency, the report's due date, the report copied as a table, and a draft of the account-opening notice
 * from «Мои реквизиты». Kopek only counts the movement: whether a report is needed is the user's (and a consultant's) call.
 */
const { t } = useI18n()
useScreenTitle(() => t('taxForeign.title'))
const today = new Date().toISOString().slice(0, 10)
const year = ref(reportYear(today))
const view = usePersonalTaxes(year)
const settings = useTaxSettings()
const rows = computed(() => view.data.value?.foreign ?? [])
const HEADERS = ['account', 'country', 'currency', 'start', 'incoming', 'outgoing', 'end']
function copyReport() {
  void copyText(foreignReportCsv(rows.value, HEADERS.map((key) => t(`taxForeign.column.${key}`))), 'taxForeign.reportCopied')
}
const draft = computed(() => {
  const requisites = settings.data.value?.settings.requisites
  const accounts = rows.value.map((row) => t('taxForeign.draftAccount', { name: row.name, country: row.country || '—', asset: row.asset }))
  return [
    t('taxForeign.draftTitle'),
    t('taxForeign.draftPerson', { name: requisites?.full_name || requisites?.name || '________', inn: requisites?.inn || '________' }),
    ...accounts,
    t('taxForeign.draftDate'),
  ].join('\n')
})
</script>

<template>
  <PageColumn data-tax-foreign>
    <YearChips v-model="year" :years="[reportYear(today), reportYear(today) + 1]" data-tour="tax-foreign" />
    <SectionState :loading="view.isPending.value" :error="view.error.value" skeleton="report" @retry="view.refetch()">
      <template v-if="view.data.value">
        <EmptyState v-if="!rows.length" compact :title="t('taxForeign.emptyTitle')" :description="t('taxForeign.emptyText')" data-tax-foreign-empty />
        <ForeignAccountCard v-for="row in rows" :key="`${row.store_id}-${row.asset}`" :row="row" :year="year" />
        <Card v-if="rows.length" flush class="divide-y divide-border px-4">
          <div class="flex items-center justify-between gap-3 py-3 text-sm" data-tax-foreign-due>
            <span class="text-muted-foreground">{{ t('taxForeign.due', { year }) }}</span>
            <span class="font-medium">{{ formatDayMonth(view.data.value.foreign_due) }} {{ view.data.value.foreign_due.slice(0, 4) }}</span>
          </div>
        </Card>
      </template>
    </SectionState>
    <Alert variant="muted">
      <Info />
      <AlertDescription>{{ t('taxForeign.note') }}</AlertDescription>
    </Alert>
    <Button v-if="rows.length" size="lg" class="w-full gap-2" data-tax-foreign-copy @click="copyReport">
      <Copy class="size-5" />{{ t('taxForeign.copyReport') }}
    </Button>
    <Card v-if="rows.length" flush class="overflow-hidden" data-tax-foreign-draft>
      <TaxCardHead :title="t('taxForeign.draft')" />
      <Scroller orientation="horizontal" :fade="false" class="mx-4 rounded-md bg-muted p-3 font-sans text-sm whitespace-pre-wrap">{{ draft }}</Scroller>
      <div class="p-4">
        <Button variant="outline" class="w-full gap-2" data-tax-foreign-draft-copy @click="copyText(draft, 'taxForeign.draftCopied')">
          <Copy class="size-4" />{{ t('taxForeign.copyDraft') }}
        </Button>
      </div>
    </Card>
  </PageColumn>
</template>

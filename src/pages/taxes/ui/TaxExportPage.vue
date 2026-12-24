<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, Info } from 'lucide-vue-next'

import { exportKinds, useSaveTaxFile, useTaxExport } from '@/features/tax-export'
import { useBusinessStores, useSaveBankStatement, useTaxSettings } from '@/features/tax-settings-edit'
import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { warningCount } from '../lib/tax-export'
import ExportHistory from './export/ExportHistory.vue'
import ExportKinds from './export/ExportKinds.vue'
import ExportPersonalLink from './export/ExportPersonalLink.vue'
import ExportPreview from './export/ExportPreview.vue'

/**
 * «Экспорт для налоговой» (boards «Tax export», «period», «KUDiR preview», «USN declaration data», «self-employed
 * register», «for accountant», «warnings», «done», «Export history»; T133): the year, what to export, its preview with
 * the warnings, then the files — XLSX, CSV, or a ZIP with the documents — and the 1C statement for the accountant.
 * Kopek prepares data and files; it files nothing.
 */
const { t } = useI18n()
useScreenTitle(() => t('taxExport.title'))
const thisYear = new Date().getFullYear()
const year = ref(thisYear)
const settings = useTaxSettings()
const regime = computed(() => settings.data.value?.settings.regime ?? 'none')
const kinds = computed(() => exportKinds(regime.value))
const kind = ref<TaxExportKind>('accountant')
watch(kinds, (list) => {
  if (!list.includes(kind.value)) kind.value = list[0]
}, { immediate: true })
const exported = useTaxExport(kind, year)
const data = computed(() => exported.data.value)
const stores = useBusinessStores()
const accounts = computed(() => stores.value.map((store) => store.name).join(', ') || t('taxExport.noAccounts'))
const income = computed(() => (data.value?.operations.length ? data.value.operations : []).reduce((sum, row) => sum + Math.max(0, Number(row.amount)), 0))
const kudirIncome = computed(() => (data.value?.kudir ?? []).reduce((sum, row) => sum + Number(row.income), 0))
const warnings = computed(() => (data.value ? warningCount(data.value.warnings) : 0))
const FORMATS = computed<TaxFileFormat[]>(() => (kind.value === 'accountant' ? ['xlsx', 'csv', 'pack'] : ['xlsx', 'csv']))
const format = ref<TaxFileFormat>('xlsx')
const save = useSaveTaxFile()
const saved = ref<string | null>(null)
const statement = useSaveBankStatement()
watch([kind, year], () => {
  saved.value = null
  if (!FORMATS.value.includes(format.value)) format.value = 'xlsx'
})
function make() {
  save.mutate({ kind: kind.value, year: year.value, format: format.value }, { onSuccess: (path) => (saved.value = path) })
}
const CHIP = 'rounded-full px-4 text-sm font-normal'
</script>

<template>
  <PageColumn data-tax-export>
    <Card flush class="grid gap-3 p-4" data-tax-export-params>
      <div class="flex flex-wrap items-center gap-2">
        <span class="mr-auto text-sm text-muted-foreground">{{ t('taxExport.period') }}</span>
        <Button
          v-for="option in [thisYear, thisYear - 1]"
          :key="option"
          :variant="year === option ? 'default' : 'outline'"
          size="sm"
          :class="[CHIP, year !== option && 'bg-card']"
          :aria-pressed="year === option"
          :data-tax-export-year="option"
          @click="year = option"
        >
          {{ option }}
        </Button>
      </div>
      <div class="flex justify-between gap-3 text-sm">
        <span class="text-muted-foreground">{{ t('taxExport.regime') }}</span><span class="text-right font-medium">{{ t(`taxSettings.regime.${regime}`) }}</span>
      </div>
      <div class="flex justify-between gap-3 text-sm">
        <span class="text-muted-foreground">{{ t('taxExport.accounts') }}</span><span class="text-right font-medium">{{ accounts }}</span>
      </div>
    </Card>
    <ExportKinds v-model="kind" :kinds="kinds" />
    <ExportPersonalLink />
    <SectionState :loading="exported.isPending.value" :error="exported.error.value" skeleton="report" @retry="exported.refetch()">
      <template v-if="data">
        <Card flush class="grid gap-1 rounded-xl p-5" data-tax-export-hero>
          <p class="text-sm text-muted-foreground">{{ t(`taxExport.kind.${data.kind}`) }} · {{ data.year }}</p>
          <p class="figure"><Money :amount="data.kind === 'kudir' ? kudirIncome : income" currency="rub" :decimals="0" /></p>
          <p class="text-sm text-muted-foreground">{{ t('taxExport.asOf', { date: formatDayMonth(data.as_of) }) }}</p>
        </Card>
        <Alert v-if="warnings" variant="warning" data-tax-export-warnings>
          <Info />
          <AlertDescription class="grid gap-0.5 text-foreground">
            <span v-if="data.warnings.no_document">
              {{ t('taxExport.warn.noDocument', { count: data.warnings.no_document }) }} · <Money :amount="data.warnings.no_document_amount" currency="rub" :decimals="0" />
            </span>
            <span v-if="data.warnings.unsorted">
              {{ t('taxExport.warn.unsorted', { count: data.warnings.unsorted }) }} · <Money :amount="data.warnings.unsorted_amount" currency="rub" :decimals="0" />
            </span>
            <span v-if="data.warnings.year_open">{{ t('taxExport.warn.yearOpen') }}</span>
          </AlertDescription>
        </Alert>
        <ExportPreview :data="data" />
      </template>
    </SectionState>
    <div class="flex flex-wrap gap-2" data-tax-export-formats>
      <Button
        v-for="option in FORMATS"
        :key="option"
        :variant="format === option ? 'default' : 'outline'"
        size="sm"
        :class="[CHIP, format !== option && 'bg-card']"
        :aria-pressed="format === option"
        :data-tax-export-format="option"
        @click="format = option"
      >
        {{ t(`taxExport.format.${option}`) }}
      </Button>
    </div>
    <div class="flex flex-wrap gap-2">
      <Button class="gap-2" :disabled="save.isPending.value" data-tax-export-save @click="make">
        <Download class="size-5" />{{ t('taxExport.make') }}
      </Button>
      <Button v-if="kind === 'accountant'" variant="outline" :disabled="statement.isPending.value" data-tax-export-1c @click="statement.mutate(year)">
        {{ t('taxExport.bankStatement') }}
      </Button>
    </div>
    <Alert v-if="saved" variant="success" data-tax-export-done>
      <AlertDescription class="text-foreground">{{ t('taxExport.done', { file: saved }) }}</AlertDescription>
    </Alert>
    <ExportHistory />
    <p class="text-xs text-muted-foreground">{{ t('taxExport.footnote') }}</p>
  </PageColumn>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Globe } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { usePersonalTaxes } from '@/features/tax-export'
import { useTaxSettings } from '@/features/tax-settings-edit'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import YearChips from './personal/YearChips.vue'
import TaxCardHead from './TaxCardHead.vue'
import TaxReserveRows from './TaxReserveRows.vue'

/**
 * «3-НДФЛ · пакет» (board «Tax export — personal pack», T134): the crypto result of the year with the estimate at the
 * rate from Settings (no rate — no estimate), and the way to «Зарубежные счета». Deposits, the broker, deductions and
 * the refund have no model yet. A hint for filling 3-НДФЛ, not a declaration.
 */
const { t } = useI18n()
useScreenTitle(() => t('taxPersonal.title'))
const thisYear = new Date().getFullYear()
const year = ref(thisYear)
const settings = useTaxSettings()
const personal = computed(() => settings.data.value?.settings.personal)
const view = usePersonalTaxes(year)
const crypto = computed(() => {
  const gain = view.data.value?.crypto
  if (!gain) return []
  return [
    { key: 'trades', label: t('taxPersonal.trades', { count: gain.trades }), amount: gain.profit },
    { key: 'loss', label: t('taxPersonal.loss'), amount: `-${gain.loss}` },
    { key: 'gain', label: t('taxPersonal.gain'), amount: gain.gain },
    ...(gain.rate && gain.tax ? [{ key: 'tax', label: t('taxPersonal.tax', { rate: gain.rate }), amount: gain.tax }] : []),
  ]
})
</script>

<template>
  <PageColumn data-tax-personal>
    <YearChips v-model="year" :years="[thisYear, thisYear - 1]" data-tour="tax-personal" />
    <SectionState :loading="view.isPending.value" :error="view.error.value" skeleton="report" @retry="view.refetch()">
      <template v-if="view.data.value">
        <TaxReserveRows v-if="personal?.crypto" :title="t('taxPersonal.crypto')" :rows="crypto" data-tax-personal-crypto />
        <p v-if="personal?.crypto && !view.data.value.crypto.rate" class="text-sm text-muted-foreground" data-tax-personal-no-rate>
          {{ t('taxPersonal.noRate') }}
        </p>
        <Card flush class="overflow-hidden">
          <TaxCardHead :title="t('taxPersonal.foreign')" />
          <RouterLink
            :to="{ name: 'money-tax-foreign' }"
            class="flex items-center gap-3 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-fine:hover:bg-muted/50"
            data-tax-personal-foreign
          >
            <IconBadge :icon="Globe" />
            <span class="grid min-w-0 flex-1 gap-0.5">
              <span class="text-base font-medium">{{ t('taxPersonal.foreignRow', { count: view.data.value.foreign.length }) }}</span>
              <span class="text-sm text-muted-foreground">{{ t('taxPersonal.foreignHint') }}</span>
            </span>
            <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
          </RouterLink>
        </Card>
      </template>
    </SectionState>
    <p class="text-xs text-muted-foreground">{{ t('taxPersonal.footnote') }}</p>
  </PageColumn>
</template>

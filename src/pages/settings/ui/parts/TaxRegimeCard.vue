<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { formatMoney } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Я веду деятельность» (boards «Taxes setup — USN 6», «self-employed», «accountant only»): the regime and its rates.
 * A rate opens «Ставки и сроки»; «Изменить» and the regime open the regime sheet. «Мои реквизиты» opens its sheet
 * (T127), «Документы» the documents (ADR 08); employees and the НПД income account wait for their rows.
 */
const props = defineProps<{ view: TaxSettingsView; businessStores: string[] }>()
const emit = defineEmits<{ regime: []; rates: []; requisites: [] }>()
const { t } = useI18n()

const regime = computed(() => props.view.settings.regime)
const values = computed(() => props.view.values)
const stores = computed(() => props.businessStores.join(', ') || t('taxSettings.none'))
const requisites = computed(() => props.view.settings.requisites.name || t('taxSettings.requisitesEmpty'))
const percent = (value: string) => `${value} %`
// money: plain — a settings row value: the yearly НПД limit in roubles
const limit = computed(() => formatMoney(values.value.npd_income_limit, { currency: 'rub', decimals: 0 }))
</script>

<template>
  <SettingsCard :title="t('taxSettings.business.title')" data-settings-tax-regime>
    <template #action>
      <Button variant="ghost" size="sm" class="-me-2 gap-1 text-muted-foreground" @click="emit('regime')">
        {{ t('taxSettings.change') }}
        <ChevronRight class="size-4.5" />
      </Button>
    </template>
    <SettingsRow :label="t('taxSettings.how')" :value="t(`taxSettings.regime.${regime}`)" @click="emit('regime')" />
    <template v-if="regime === 'npd'">
      <SettingsRow :label="t('taxSettings.npd.individual')" :value="percent(values.npd_individual_rate)" @click="emit('rates')" />
      <SettingsRow :label="t('taxSettings.npd.company')" :value="percent(values.npd_company_rate)" @click="emit('rates')" />
      <SettingsRow :label="t('taxSettings.npd.limit')" :value="limit" @click="emit('rates')" />
    </template>
    <template v-else-if="regime === 'usn_income' || regime === 'usn_income_expense'">
      <SettingsRow
        :label="t('taxSettings.rate')"
        :value="percent(regime === 'usn_income' ? values.usn_income_rate : values.usn_expense_rate)"
        @click="emit('rates')"
      />
      <SettingsRow :label="t('taxSettings.requisites')" :value="requisites" @click="emit('requisites')" />
      <SettingsRow
        :label="t('taxSettings.documents')"
        :value="t('taxSettings.documentsValue')"
        :to="{ name: 'documents' }"
        data-settings-tax-documents
      />
      <SettingsRow fixed :label="t('taxSettings.businessStores')" :value="stores" />
    </template>
    <template v-else-if="regime === 'export_only'">
      <SettingsRow fixed :label="t('taxSettings.businessStores')" :value="stores" />
      <SettingsRow :label="t('taxSettings.requisites')" :value="requisites" @click="emit('requisites')" />
    </template>
  </SettingsCard>
</template>

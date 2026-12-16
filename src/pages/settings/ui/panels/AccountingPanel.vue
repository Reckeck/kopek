<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useBankPushState } from '@/entities/bank-op'
import { useTaxSummary } from '@/features/tax-settings-edit'
import { useAreas } from '@/shared/lib/areas'

import { useSettingsSummary } from '../../model/use-settings-summary'
import { useSourcesSummary } from '../../model/use-sources'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'

/**
 * «Учёт» (boards 394733, 1072002): categories (they lead to «Категории и правила», boards 528789, 994844), data
 * sources, notifications and taxes (the regime, or «выключено»); taxes and documents only with the «Бизнес» module.
 */
const { t } = useI18n()
const summary = useSettingsSummary()
const sources = useSourcesSummary()
const taxes = useTaxSummary()
const areas = useAreas()
/** Only a phone with Android gives an app the notifications. */
const bankPush = useBankPushState()
const bankOn = computed(() => bankPush.data.value?.banks.filter((bank) => bank.on).map((bank) => bank.name).join(', ') ?? '')
</script>

<template>
  <SettingsCard :title="t('settingsScreen.section.accounting')" data-tour="settings-accounting">
    <SettingsRow
      :label="t('settingsScreen.categories')"
      :value="summary.categoryCount.value"
      :to="{ name: 'money-categories' }"
      data-settings-categories
    />
    <SettingsRow :label="t('settingsScreen.sources')" :value="sources" :to="{ name: 'settings', query: { section: 'sources' } }" />
    <SettingsRow
      :label="t('settingsScreen.notifications')"
      :value="summary.notifications.value"
      :to="{ name: 'settings', query: { section: 'notifications' } }"
    />
    <SettingsRow
      v-if="bankPush.data.value?.supported"
      :label="t('bankPush.settingsTitle')"
      :value="bankOn || t('bankPush.off')"
      :muted="!bankOn"
      :to="{ name: 'settings', query: { section: 'bank-push' } }"
      data-settings-bank-push-row
    />
    <SettingsRow
      v-if="areas.on.value.business"
      :label="t('settingsScreen.section.taxes')"
      :value="taxes.label.value"
      :muted="!taxes.on.value"
      :to="{ name: 'settings', query: { section: 'taxes' } }"
      data-settings-taxes-row
    />
    <SettingsRow
      v-if="areas.on.value.business"
      :label="t('documentSettings.title')"
      :value="t('documentSettings.hint')"
      :to="{ name: 'settings', query: { section: 'documents' } }"
      data-settings-documents-row
    />
  </SettingsCard>
</template>

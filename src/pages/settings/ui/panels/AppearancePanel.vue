<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useRates } from '@/features/rates-follow'
import { openRates } from '@/shared/lib/tools'
import { useSettingsStore } from '@/shared/store/settings'
import { OptionPicker } from '@/shared/ui/option-picker'

import { useAppSetting } from '../../model/use-app-setting'
import { useSettingsSummary } from '../../model/use-settings-summary'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'
import BaseCurrencyDialog from '../sheets/BaseCurrencyDialog.vue'

/**
 * «Вид» (boards 394733, 1071721): the theme, the language, the main currency and the followed rates (Q20), each a
 * row that opens its choice (the rates in a dialog).
 * The palettes of a theme are a later task: the row offers the light, dark or system mode.
 */
const { t } = useI18n()
const settings = useSettingsStore()
const summary = useSettingsSummary()
const save = useAppSetting()
const currencyOpen = ref(false)
/** «Курсы · USD, EUR, BTC ›» (Q20): the followed rates in a dialog. */
const rates = useRates()

const themes = computed(() =>
  (['auto', 'light', 'dark'] as const).map((value) => ({ value, label: t(`settings.theme.${value}`) })),
)
const languages = computed(() =>
  (['auto', 'ru', 'en'] as const).map((value) => ({ value, label: t(`settings.locale.${value}`) })),
)
const theme = computed({
  get: () => settings.theme,
  set: (value: string) => save.mutate({ theme: value as Theme }),
})
const language = computed({
  get: () => settings.locale,
  set: (value: string) => save.mutate({ locale: value as Locale }),
})
</script>

<template>
  <SettingsCard :title="t('settingsScreen.section.appearance')" data-tour="appearance-settings">
    <OptionPicker v-model="theme" variant="row" :label="t('settingsScreen.theme')" :title="t('settingsScreen.theme')" :options="themes" />
    <OptionPicker
      v-model="language"
      variant="row"
      :label="t('settingsScreen.language')"
      :title="t('settingsScreen.language')"
      :options="languages"
    />
    <SettingsRow
      :label="t('settingsScreen.baseCurrency')"
      :value="summary.baseCurrency.value"
      data-settings-currency-row
      @click="currencyOpen = true"
    />
    <SettingsRow
      :label="t('settingsRates.title')"
      :value="rates.summary.value"
      @click="openRates"
      data-settings-rates-row
    />
    <BaseCurrencyDialog v-model:open="currencyOpen" />
  </SettingsCard>
</template>

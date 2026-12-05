<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useRates } from '@/features/rates-follow'
import { isDefaultTheme } from '@/shared/lib/theme/registry'
import { openRates } from '@/shared/lib/tools'
import { useSettingsStore } from '@/shared/store/settings'
import { OptionPicker } from '@/shared/ui/option-picker'

import { useAppSetting } from '../../model/use-app-setting'
import { useCurrentTheme } from '../../model/use-current-theme'
import { useSettingsSummary } from '../../model/use-settings-summary'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'
import BaseCurrencyDialog from '../sheets/BaseCurrencyDialog.vue'
import ThemeDialog from '../sheets/ThemeDialog.vue'

/**
 * «Вид» (boards 394733, 1071721): the theme, the language, the main currency and the followed rates (Q20), each a
 * row that opens its choice (the rates in a dialog).
 * The theme row names the mode and the palette and opens a sheet with the modes, the palettes, import and the editor.
 */
const { t } = useI18n()
const settings = useSettingsStore()
const summary = useSettingsSummary()
const save = useAppSetting()
const currencyOpen = ref(false)
const themeOpen = ref(false)
const { theme: currentTheme } = useCurrentTheme()
/** «Тёмная · Dracula»: the mode, then the palette in force (under «Как в системе» the one the system picks); a default theme is just the mode. */
const themeSummary = computed(() => {
  const mode = t(`settings.theme.${settings.theme}`)
  return isDefaultTheme(currentTheme.value.id) ? mode : `${mode} · ${currentTheme.value.name}`
})
/** «Курсы · USD, EUR, BTC ›» (Q20): the followed rates in a dialog. */
const rates = useRates()

const languages = computed(() =>
  (['auto', 'ru', 'en'] as const).map((value) => ({ value, label: t(`settings.locale.${value}`) })),
)
const language = computed({
  get: () => settings.locale,
  set: (value: string) => save.mutate({ locale: value as Locale }),
})
</script>

<template>
  <SettingsCard :title="t('settingsScreen.section.appearance')" data-tour="appearance-settings">
    <SettingsRow :label="t('settingsScreen.theme')" :value="themeSummary" data-tour="settings-theme" @click="themeOpen = true" />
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
    <ThemeDialog v-model:open="themeOpen" />
    <BaseCurrencyDialog v-model:open="currencyOpen" />
  </SettingsCard>
</template>

<script setup lang="ts">
// check-ui-ignore invalidate-all: a new main currency changes every figure on every screen
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Info } from 'lucide-vue-next'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { CurrencyPicker } from '@/entities/currency'
import { useSettingsStore } from '@/shared/store/settings'
import { pluralForm } from '@/shared/lib/plural-form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { useSettingsSummary } from '../../model/use-settings-summary'
import ChoiceList from '../parts/ChoiceList.vue'

/**
 * «Основная валюта» (board 396941): the favourite currencies as a choice of one, any other one from the whole
 * catalog under them, and what a change recounts. A pick is saved at once; the operations keep their own currency.
 */
const open = defineModel<boolean>('open', { required: true })
const { t, locale } = useI18n()
const settings = useSettingsStore()
const summary = useSettingsSummary()
const queryClient = useQueryClient()

/** The first four favourites, and the current one when it is not among them. */
const codes = computed(() => {
  const list = settings.favoriteCurrencies.slice(0, 4).map((code) => code.toLowerCase())
  return list.includes(settings.baseCurrency) ? list : [settings.baseCurrency, ...list]
})
/** «Другая валюта · 168 валют ›» (board 1039348): how many fiat currencies the whole catalog offers. */
const catalogCount = computed(() => {
  const count = settings.fiatCurrencies.length
  return count ? t(`settingsScreen.currency.count.${pluralForm(count, locale.value)}`, { count }) : ''
})
const choices = computed(() => codes.value.map((code) => ({ value: code, label: summary.currencyLabel(code) })))

const save = useMutation({
  mutationFn: (code: string) => settings.updateApp({ base_currency: code, base_currency_chosen: true }),
  onSuccess: () => queryClient.invalidateQueries(),
  meta: {
    success: (_data, code) => t('baseChange.done', { code: String(code).toUpperCase() }),
    error: 'settings.saveFailed',
  },
})
const picked = computed({
  get: () => settings.baseCurrency,
  set: (code: string) => {
    if (code && code.toLowerCase() !== settings.baseCurrency) save.mutate(code.toLowerCase())
  },
})
</script>

<template>
  <Dialog v-model:open="open" :title="t('settingsScreen.baseCurrency')" size="sheet" plain overlay="settings-currency">
    <div class="grid gap-4" data-settings-currency>
      <ChoiceList v-model="picked" name="base-currency" :choices="choices" />
      <CurrencyPicker v-model="picked">
        <template #trigger>
          <Button
            variant="ghost"
            class="-mt-4 h-auto min-h-11 w-full justify-between gap-3 rounded-none border-t border-border px-0 py-3 font-normal hover:bg-transparent active:bg-transparent"
            data-settings-currency-other
          >
            <span class="text-sm text-muted-foreground">{{ t('settingsScreen.currency.other') }}</span>
            <span class="ms-auto text-sm font-medium">{{ catalogCount }}</span>
            <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
          </Button>
        </template>
      </CurrencyPicker>
      <p class="flex gap-3 rounded-md bg-muted px-4 py-3 text-sm">
        <Info class="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
        {{ t('settingsScreen.currency.note') }}
      </p>
    </div>
  </Dialog>
</template>

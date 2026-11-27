<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { CurrencyPicker } from '@/entities/currency'
import { currencySymbol } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

/**
 * The currency of the amount on a cash wallet (one wallet, any fiat): the wallet's own currencies as chips, the
 * lit one is the amount's; «Другая» opens the project's `CurrencyPicker` for any other fiat, which then joins the
 * chips. `codes` are the wallet's currencies, the default first; the model is the chosen code.
 */
const props = defineProps<{ codes: string[] }>()
const model = defineModel<string>({ required: true })
const { t } = useI18n()

/** The wallet's currencies, then a picked one the wallet does not hold. */
const chips = computed(() => (model.value && !props.codes.includes(model.value) ? [...props.codes, model.value] : props.codes))
const chip = (lit: boolean) => `h-9 gap-1.5 rounded-full px-3 text-sm font-normal ${lit ? '' : 'bg-card text-foreground'}`
</script>

<template>
  <fieldset class="m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0" :aria-label="t('quickAdd.currency')" data-quick-currency>
    <Button
      v-for="code in chips"
      :key="code"
      type="button"
      :class="chip(code === model)"
      :variant="code === model ? 'default' : 'outline'"
      :aria-pressed="code === model"
      :data-currency-chip="code"
      @click="model = code"
    >
      {{ currencySymbol(code) === code ? code : `${currencySymbol(code)} ${code}` }}
    </Button>
    <CurrencyPicker
      :model-value="''"
      label=""
      :kinds="['fiat']"
      class="w-auto"
      @update:model-value="(code: string) => code && (model = code.toUpperCase())"
    >
      <template #trigger>
        <Button type="button" variant="outline" :class="[chip(false), 'text-muted-foreground']" data-currency-other>
          <Plus class="size-4" aria-hidden="true" />{{ t('quickAdd.otherCurrency') }}
        </Button>
      </template>
    </CurrencyPicker>
  </fieldset>
</template>

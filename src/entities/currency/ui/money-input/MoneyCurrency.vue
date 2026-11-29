<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { CurrencyPicker } from '../currency-picker'
import { currencyLabel } from './currency-label'
import { MONEY_CURRENCY_CHIP, MONEY_CURRENCY_WIDTH } from './money-input.constants'
import type { MoneyInputProps, MoneyInputSize } from './money-input.types'

/**
 * The currency inside a `MoneyInput`'s border: a button that opens `CurrencyPicker` anchored to it, or the
 * currency as plain text when it cannot change. The model is the code in the case the form keeps it.
 */
const props = defineProps<{
  size: MoneyInputSize
  currencies?: string[]
  preferred?: string[]
  kinds?: MoneyInputProps['kinds']
  fixed?: boolean
  unavailable?: MoneyInputProps['unavailable']
}>()
const model = defineModel<string>({ required: true })
const { t } = useI18n()

const locked = computed(() => props.fixed || props.currencies?.length === 1)
const label = computed(() => currencyLabel(model.value))
/** The picker's model is lower case; the form's case is kept on the way back. */
const upper = computed(() => model.value !== '' && model.value === model.value.toUpperCase())
const picked = computed({
  get: () => model.value.toLowerCase(),
  set: (code: string) => {
    if (code) model.value = upper.value ? code.toUpperCase() : code
  },
})
/** «฿ THB»: the symbol and the code; a currency with no symbol of its own reads once («CHF»). */
const code = computed(() => model.value.toUpperCase())
const symbol = computed(() => (label.value && label.value !== code.value ? label.value : ''))
const chip = computed(() =>
  cn('inline-flex shrink-0 items-center justify-center gap-1 rounded-full whitespace-nowrap', MONEY_CURRENCY_WIDTH[props.size], MONEY_CURRENCY_CHIP[props.size]),
)
</script>

<template>
  <!-- One currency: the same chip as the picker's, filled and without a chevron — owner, 29.11: the bare text looked
       stray beside the amount. -->
  <span
    v-if="locked"
    :class="cn(chip, 'border border-transparent bg-muted font-medium text-muted-foreground')"
    :aria-label="t('moneyInput.currencyFixed', { code })"
    :data-money-currency="code"
    data-money-currency-fixed
  >
    <span v-if="symbol" class="text-foreground">{{ symbol }}</span>
    <span>{{ code }}</span>
    <!-- The chevron's room: a fixed and a changeable currency take the same width. -->
    <span class="size-4 shrink-0" aria-hidden="true" />
  </span>
  <CurrencyPicker
    v-else
    v-model="picked"
    label=""
    :kinds="props.kinds ?? ['fiat']"
    :only="props.currencies"
    :preferred="props.preferred"
    :unavailable="props.unavailable"
    :notice="false"
    class="w-auto"
  >
    <template #trigger>
      <Button
        type="button"
        variant="outline"
        :class="
          cn(
            chip,
            'border-input bg-background font-medium text-foreground shadow-none',
            'hover:border-foreground/40 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
            'data-[state=open]:border-foreground/60 data-[state=open]:bg-muted',
          )
        "
        :aria-label="t('moneyInput.currencyChange', { code })"
        :data-money-currency="code"
      >
        <template v-if="code">
          <span v-if="symbol">{{ symbol }}</span>
          <span :class="symbol && 'text-muted-foreground'">{{ code }}</span>
        </template>
        <span v-else class="text-muted-foreground">{{ t('moneyInput.currencyPick') }}</span>
        <ChevronDown class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Button>
    </template>
  </CurrencyPicker>
</template>

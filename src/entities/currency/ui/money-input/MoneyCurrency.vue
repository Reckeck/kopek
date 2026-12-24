<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { interactiveVariants } from '@/shared/ui/interactive'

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
/**
 * «฿ THB»: the symbol and the code; a currency with no symbol of its own reads once («CHF»). The `inline` half of an
 * exchange row shows the code alone, so a long wallet name beside it leaves room for the amount.
 */
const code = computed(() => model.value.toUpperCase())
const symbol = computed(() => (props.size !== 'inline' && label.value && label.value !== code.value ? label.value : ''))
const chip = computed(() =>
  cn(
    'inline-flex h-full shrink-0 items-center justify-center gap-1.5 rounded-none rounded-r-[inherit] border-0 whitespace-nowrap',
    MONEY_CURRENCY_WIDTH[props.size],
    MONEY_CURRENCY_CHIP[props.size],
  ),
)
</script>

<template>
  <!-- The currency is a segment of the field, behind a divider (owner 07.12: the pill inside the input looked bad);
       one currency is the same segment, muted and without the chevron. -->
  <!-- The divider stops short of the field's border (owner 07.12: a full-height line ran into the edges). -->
  <span class="h-1/2 w-px shrink-0 bg-input" aria-hidden="true" data-money-currency-divider />
  <span
    v-if="locked"
    :class="cn(chip, 'font-medium text-muted-foreground')"
    :aria-label="t('moneyInput.currencyFixed', { code })"
    :data-money-currency="code"
    data-money-currency-fixed
  >
    <span v-if="symbol">{{ symbol }}</span>
    <span :class="symbol && 'text-muted-foreground'">{{ code }}</span>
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
            interactiveVariants({ kind: 'row' }),
            'bg-transparent font-medium text-foreground shadow-none data-[state=open]:bg-muted',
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

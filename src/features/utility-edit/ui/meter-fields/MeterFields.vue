<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'
import { currencySymbol, formatQuantity } from '@/shared/lib/format'
import { fillFormula, prettyFormula } from '@/shared/lib/utility-formula'

import { FORMULA_VARIABLES, type MeterMode } from '../../meter-formula'
import { useUtilityForm } from '../../model/use-utility-form'
import { ZONE_COUNTS, type ZoneCount } from '../../utility-edit.constants'
import { ItemRow } from '../item-row'

/**
 * A meter's rows of the item sheet (board 482971): the unit, the zones, the tariff, and how the sum is made —
 * consumption × tariff, or a formula with the names to insert and a check on the last readings.
 */
const { t, locale } = useI18n()
const { unit, tariff, meterMode, formula, zoneCount, setZoneCount, currency, preview, sample, form } = useUtilityForm()

const quantity = (value: string) => formatQuantity(value, 3)
const ru = computed(() => locale.value === 'ru')
/** `Check on the latest readings: (209 − 205) × 3.5 × 10 = 140.00 ₽`. */
const check = computed(() => {
  const result = preview.value
  if (!result?.amount || result.issue || !formula.value.trim()) return null
  const reading = result.input.readings[0]
  const text =
    result.input.readings.length === 1 && reading
      ? fillFormula(prettyFormula(formula.value), {
          current: quantity(reading.current),
          previous: quantity(reading.previous),
          used: quantity(String(Math.max(0, Number(reading.current) - Number(reading.previous)))),
          tariff: quantity(tariff.value || '0'),
        })
      : prettyFormula(formula.value)
  return { label: t(sample.value ? 'utilityEdit.checkLast' : 'utilityEdit.checkSample'), text: `${text} =`, amount: result.amount }
})

/** Puts a name where the caret is in the formula field. */
async function insert(word: string) {
  const field = document.querySelector<HTMLInputElement>('#utility-formula')
  const at = field?.selectionStart ?? formula.value.length
  const before = formula.value.slice(0, at)
  const gap = before && !/[\s(]$/.test(before) ? ' ' : ''
  formula.value = `${before}${gap}${word}${formula.value.slice(at)}`
  await nextTick()
  const caret = at + gap.length + word.length
  field?.focus()
  field?.setSelectionRange(caret, caret)
}
const zoneOptions = computed(() => ZONE_COUNTS.map((count) => ({ value: count, label: t(`utilityEdit.zoneCount.${count}`) })))
const modeOptions = computed(() => [
  { value: 'tariff', label: t('utilitiesScreen.item.byTariff') },
  { value: 'formula', label: t('utilities.mode.formula') },
])
const onZones = (value: unknown) => value && setZoneCount(value as ZoneCount)
function onMode(value: unknown) {
  if (value) meterMode.value = value as MeterMode
}
const INLINE = 'h-9 w-32 border-transparent bg-transparent text-right shadow-none hover:border-input focus-visible:border-input'
</script>

<template>
  <ItemRow for="utility-unit" :label="t('utilities.unit')" required :error="form.error('unit')">
    <Input id="utility-unit" v-model="unit" :class="INLINE" placeholder="—" />
  </ItemRow>
  <div class="border-b border-border" :data-invalid="form.invalidAttr('zones')">
    <OptionPicker
      :model-value="zoneCount ?? ''"
      variant="row"
      :label="t('utilitiesScreen.item.zones')"
      :title="t('utilitiesScreen.item.zones')"
      :options="zoneOptions"
      @update:model-value="onZones"
    />
    <p v-if="form.error('zones')" class="pb-1 text-right text-xs text-destructive" role="alert">{{ form.error('zones') }}</p>
  </div>
  <ItemRow for="utility-tariff" :label="t('utilityEdit.tariff')" :required="meterMode === 'tariff'" :error="form.error('tariff')">
    <AmountInput id="utility-tariff" v-model="tariff" placeholder="0" :class="['w-32 border-transparent shadow-none hover:border-input', '[&_input]:text-right']">
      <template #suffix><span class="pe-2 text-sm">{{ currencySymbol(currency) }}</span></template>
    </AmountInput>
  </ItemRow>
  <div class="border-b border-border" data-utility-mode>
    <OptionPicker
      :model-value="meterMode"
      variant="row"
      :label="t('utilitiesScreen.item.sum')"
      :title="t('utilitiesScreen.item.sum')"
      :options="modeOptions"
      @update:model-value="onMode"
    />
  </div>
  <template v-if="meterMode === 'formula'">
    <ItemRow for="utility-formula" :label="t('utilities.formula')" required :error="form.error('formula')">
      <Input id="utility-formula" v-model="formula" class="h-9 w-48 text-right" :placeholder="t('utilities.formulaPlaceholder')" autocomplete="off" spellcheck="false" />
    </ItemRow>
    <div class="flex flex-wrap items-center gap-1.5 py-2" data-formula-names>
      <span class="text-xs text-muted-foreground">{{ t('utilityEdit.insert') }}</span>
      <Button
        v-for="[word, latin] in FORMULA_VARIABLES"
        :key="word"
        type="button"
        variant="outline"
        size="sm"
        class="h-7 px-2 text-xs font-normal text-muted-foreground touch-hit"
        @click="insert(ru ? word : latin)"
      >
        {{ ru ? word : latin }}
      </Button>
    </div>
    <p v-if="check" class="pb-2 text-xs text-muted-foreground tabular-nums" data-utility-example>
      {{ check.label }} {{ check.text }} <Money :amount="check.amount" :currency="currency" :decimals="2" />
    </p>
  </template>
</template>

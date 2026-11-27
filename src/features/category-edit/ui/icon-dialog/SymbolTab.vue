<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { cleanSymbol, SYMBOL_MAX } from '../../lib/category-look-draft'

/** «Символ»: one or two characters typed by hand, with the count the board shows («2 из 2»). */
const symbol = defineModel<string>({ required: true })
const { t } = useI18n()
const set = (typed: string | number) => (symbol.value = cleanSymbol(String(typed)))
</script>

<template>
  <div class="grid gap-1" data-category-icon-tab="symbol">
    <FormField for="category-icon-symbol" :label="t('categoryIcon.symbol.label')">
      <div class="relative">
        <Input
          id="category-icon-symbol"
          :model-value="symbol"
          class="h-14 pr-16 text-2xl font-medium"
          autocomplete="off"
          @update:model-value="set"
        />
        <span class="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs text-muted-foreground tabular-nums">
          {{ t('categoryIcon.symbol.count', { count: [...symbol].length, max: SYMBOL_MAX }) }}
        </span>
      </div>
    </FormField>
    <p class="text-xs text-muted-foreground">{{ t('categoryIcon.symbol.hint') }}</p>
  </div>
</template>

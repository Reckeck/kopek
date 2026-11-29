<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { CurrencyPicker } from '@/entities/currency'
import { currencySymbol } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import { useUtilityForm } from '../../model/use-utility-form'
import { ItemRow } from '../item-row'

/** «Валюта» (Q89): what the item is paid in — the paying wallet's money by default, else the home's; never silently the base. */
const { t } = useI18n()
const { currency } = useUtilityForm()
</script>

<template>
  <ItemRow for="utility-currency" :label="t('utilityEdit.currency')" data-utility-currency>
    <CurrencyPicker v-model="currency" label="" :kinds="['fiat', 'crypto']">
      <template #trigger="{ open }">
        <Button id="utility-currency" type="button" variant="ghost" class="h-9 gap-1 px-2 text-body font-medium" @click="open">
          {{ currencySymbol(currency) }} {{ currency.toUpperCase() }}
          <ChevronRight class="size-4 shrink-0 text-tertiary" aria-hidden="true" />
        </Button>
      </template>
    </CurrencyPicker>
  </ItemRow>
</template>

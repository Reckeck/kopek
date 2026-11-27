<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { formatDayMonth, formatMonthKey } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { MonthPicker } from '@/shared/ui/month-picker'

import BillLineRow from './BillLineRow.vue'
import { useUtilityBill } from './model/use-utility-bill'
import type { UtilityBillDialogProps } from './utility-bill.types'

/**
 * «Счёт за октябрь» (boards 482759, 1029666): a tick per line with what it is made of, the month it is for (paid in
 * November for October; another month from the picker), the total of the ticked lines, the wallet, and «Оплатить» —
 * every ticked line becomes its payment in the item's category.
 */
const props = defineProps<UtilityBillDialogProps>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const state = useUtilityBill(props, open)
const { period, rows, storeId, form, pay } = state

const monthName = (value: string) => formatMonthKey(value, { month: 'long' }).toLowerCase()
const title = computed(() => t('utilitiesScreen.billSheet.title', { month: monthName(period.value) }))
const periodLabel = computed(() => {
  const month = formatMonthKey(period.value, { month: 'long' })
  const head = `${month.charAt(0).toUpperCase()}${month.slice(1)} ${period.value.slice(0, 4)}`
  const read = state.readAt.value
  return read ? `${head} · ${t('utilitiesScreen.billSheet.readOn', { date: formatDayMonth(read) })}` : head
})
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="utility-bill" :title="title">
    <form id="utility-bill-form" class="grid gap-0" data-bill-form @submit.prevent="form.submit(pay.mutate, $event)">
      <p v-if="state.bill.isSuccess.value && !rows.length" class="text-sm text-muted-foreground">{{ t('utilities.empty') }}</p>
      <ul class="flex flex-col" :data-invalid="form.error('lines') ? '' : undefined">
        <BillLineRow v-for="row in rows" :key="row.line.item.id" :row="row" :automation="state.automationName(row.line)" />
      </ul>
      <p v-if="form.error('lines')" class="pt-2 text-xs text-destructive" role="alert">{{ form.error('lines') }}</p>
      <div class="flex min-h-12 items-center gap-2 border-b border-border" data-bill-period>
        <span class="shrink-0 text-sm text-muted-foreground">{{ t('utilitiesScreen.billSheet.period') }}</span>
        <span class="ms-auto flex min-w-0 items-center [&_[data-month-picker-trigger]]:text-sm">
          <MonthPicker v-model="period" :label="periodLabel" :title="t('utilitiesScreen.billSheet.period')" />
          <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </span>
      </div>
      <div class="flex min-h-12 items-center gap-2">
        <span class="text-sm text-muted-foreground">{{ t('utilityBill.total') }}</span>
        <span class="ms-auto text-sm font-medium tabular-nums" data-bill-total><Money :amount="state.total.value" :currency="state.currency.value" :decimals="0" /></span>
      </div>
      <FormField for="bill-store" class="pt-1.5" :error="form.error('store')">
        <StoreNodeSelect
          id="bill-store"
          v-model="storeId"
          variant="plate"
          :nodes="state.wallets.value"
          :invalid="Boolean(form.error('store'))"
          :placeholder="t('utilityBill.pickStore')"
        />
      </FormField>
      <Button type="submit" class="mt-2 h-11 w-full text-base" :loading="pay.isPending.value" data-bill-pay>
        <span>{{ t('utilitiesScreen.bill.pay') }} <Money :amount="state.total.value" :currency="state.currency.value" :decimals="0" /></span>
      </Button>
    </form>
  </Dialog>
</template>

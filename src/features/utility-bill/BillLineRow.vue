<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyPhrase } from '@/entities/currency'
import { Checkbox } from '@/shared/ui/checkbox'

import { lineNote, payable } from './model/line-note'
import type { BillRow } from './utility-bill.types'

/**
 * One line of the bill (board 482759): the item's name, what it is made of under it, and the tick on the right.
 * A line that cannot be paid now (no reading yet, paid already, paid by an automation) keeps its tick off.
 */
const props = defineProps<{ row: BillRow; automation: string | null }>()
const { t } = useI18n()

const note = computed(() => lineNote(props.row.line, t, props.automation))
const canPay = computed(() => payable(props.row.line))
const id = computed(() => `bill-line-${props.row.line.item.id}`)
</script>

<template>
  <li class="flex min-h-17 items-center gap-3 border-b border-border py-2.5" data-bill-line>
    <label :for="id" class="grid min-w-0 flex-1 gap-0.5" :class="!canPay && 'opacity-60'">
      <span class="truncate text-base font-medium">{{ props.row.line.item.name }}</span>
      <span class="truncate text-sm text-muted-foreground tabular-nums"><MoneyPhrase :parts="note" /></span>
    </label>
    <Checkbox
      :id="id"
      v-model="props.row.include"
      class="size-5.5 shrink-0"
      :disabled="!canPay"
      :aria-label="t('utilityBill.include', { name: props.row.line.item.name })"
    />
  </li>
</template>

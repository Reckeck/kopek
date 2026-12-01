<script setup lang="ts">
import type { Component } from 'vue'
import { RouterLink, type RouteLocationRaw, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { CalendarClock, ChevronRight, Receipt } from 'lucide-vue-next'

import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useCopyAmountAction, useOpenAction } from '@/shared/ui/row-menu'

import { useUtilityDraft } from '../model/use-utility-draft'

/** A bill item's row (mockup List row): icon, name, what it is made of, the sum and a chevron; it opens the item. */
const props = defineProps<{
  to: RouteLocationRaw
  title: string
  subtitle?: string
  icon: Component
  negative?: boolean
  /** The sum the row shows: «Копировать сумму» in its menu. */
  sum?: { amount: string | number; currency: string } | null
  /** «За прошлые месяцы…» (Q93b): where its sheet opens. */
  backdate?: RouteLocationRaw
  /** «Записать расход» (the month's payment as a draft): the item's id. */
  itemId?: string
}>()
defineSlots<{ value(): unknown }>()
const router = useRouter()
const { t } = useI18n()
const openAction = useOpenAction()
const copyAmount = useCopyAmountAction()
const draft = useUtilityDraft()
/** A right click (a long press on touch): open the item, copy its sum, record its payment as a draft, enter past months. */
const actions = () => [
  openAction(() => void router.push(props.to)),
  ...(props.sum ? [copyAmount(props.sum.amount, { currency: props.sum.currency, decimals: 0 })] : []),
  ...(props.itemId
    ? [{ id: 'record', label: t('utilities.recordExpense'), icon: Receipt, run: () => draft.mutate(props.itemId as string) }]
    : []),
  ...(props.backdate
    ? [{ id: 'backdate', label: t('utilityBackdate.action'), icon: CalendarClock, run: () => void router.push(props.backdate as RouteLocationRaw) }]
    : []),
]
</script>

<template>
  <RowMenu :actions="actions" :sheet="{ title: props.title, description: props.subtitle }">
  <RouterLink
    :to="props.to"
    class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
      pointer-fine:hover:bg-muted/50"
    data-utility-row
  >
    <ListRow class="min-w-0 flex-1" size="large" :title="props.title" :subtitle="props.subtitle" :icon="props.icon" :tone="props.negative ? 'negative' : 'ink'">
      <template #value><slot name="value" /></template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
  </RouterLink>
  </RowMenu>
</template>

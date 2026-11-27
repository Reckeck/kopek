<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { CalendarDays, ChevronRight, Repeat } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { openEntity } from '@/shared/lib/entity-link'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { useEntityMenu } from '@/shared/ui/entity-link'
import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useOpenAction } from '@/shared/ui/row-menu'

import { paymentTarget } from '../../lib/payments-calendar'
import RegularCardHead from '../RegularCardHead.vue'

/**
 * A list card of the payments calendar (board 478478): «20 ноября» (the chosen day) or «Дальше». A row is icon, title,
 * the kind (and the date with `dated`), the signed sum (money in green) and a chevron; it opens what planned it.
 * The `#empty` slot shows when there are no items.
 */
const props = defineProps<{ title: string; items: readonly UpcomingItem[]; dated?: boolean }>()
const { t } = useI18n()
const router = useRouter()

const subtitle = (item: UpcomingItem) =>
  [props.dated ? formatDayMonth(`${item.date}T12:00:00`) : '', t(`homeScreen.upcoming.kind.${item.kind}`)].filter(Boolean).join(' · ')
const income = (item: UpcomingItem) => Number(item.amount) > 0

function open(item: UpcomingItem) {
  const target = paymentTarget(item)
  if (!target) return
  if ('route' in target) void router.push(target.route)
  else openEntity(target.entity)
}
const entityMenu = useEntityMenu()
const openAction = useOpenAction()
/** The right click (a long press on touch): an account's actions as on its card; other items open what planned them. */
function menuOf(item: UpcomingItem) {
  const target = paymentTarget(item)
  if (!target) return []
  if ('entity' in target) return entityMenu(target.entity, item.title)
  return [openAction(() => open(item))]
}
</script>

<template>
  <Card flush class="overflow-hidden">
    <RegularCardHead :title="props.title" />
    <slot v-if="!props.items.length" name="empty" />
    <div v-else class="divide-y divide-border">
      <RowMenu
        v-for="item in props.items"
        :key="`${item.kind}:${item.source_id}:${item.date}`"
        :actions="() => menuOf(item)"
        :disabled="!paymentTarget(item)"
        :sheet="{ title: item.title, description: subtitle(item) }"
      >
      <Button
        variant="ghost"
        size="block"
        class="w-full gap-3 rounded-none px-4 py-0 font-normal"
        :disabled="!paymentTarget(item)"
        data-payments-row
        @click="open(item)"
      >
        <ListRow
          class="min-w-0 flex-1"
          size="large"
          :title="item.title"
          :subtitle="subtitle(item)"
          :icon="item.kind === 'automation' ? Repeat : CalendarDays"
          :tone="income(item) ? 'positive' : 'ink'"
        >
          <template v-if="item.amount !== null" #value>
            <Money :amount="item.amount" :currency="item.asset?.symbol" :decimals="0" :flow="income(item) ? 'income' : 'expense'" />
          </template>
        </ListRow>
        <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
      </Button>
      </RowMenu>
    </div>
  </Card>
</template>

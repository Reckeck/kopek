<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { House } from 'lucide-vue-next'

import { RentMoveDialog } from '@/features/rent-move'
import { MonthPaidLine } from '@/features/utility-month'
import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { ActionMenu } from '@/shared/ui/action-menu'
import { TEXT_LINK } from '@/shared/ui/interactive'
import { RowMenu, useOpenAction } from '@/shared/ui/row-menu'

import type { MonthItemRow } from '../lib/month-rows'
import { rentDueDate, rentOverdue } from '../lib/rent-status'
import { utilityHereLink } from '../lib/utility-link'

/**
 * The rent line of the picked month in a home's month block (owner 18.12: every action in one place): its name (opens
 * the month sheet, where the rent is paid with the bill's one «Оплатить»), «✓ оплачено …», «к оплате» or «просрочено»
 * by the rent's own day. Its «⋯» opens the rent's terms and, while the month sheet does not offer it (no one-rate
 * meter), «Переезд».
 */
const props = defineProps<{ row: MonthItemRow; period: string; account: string; offerMove: boolean }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const openAction = useOpenAction()
const moving = ref(false)

const item = computed(() => props.row.line.item)
const status = computed(() => props.row.status)
const dueDay = computed(() => ('housing' in item.value.kind ? item.value.kind.housing.due_day : 1))
const due = computed(() => rentDueDate(props.period, dueDay.value))
const overdue = computed(() => rentOverdue(status.value.kind, props.period, dueDay.value, localDate(new Date())))
const here = (sheet: Record<string, string>) => utilityHereLink(sheet, route.query)
const actions = computed(() => [
  openAction(() => void router.push(here({ item: item.value.id }))),
  ...(props.offerMove ? [{ id: 'rent-move', label: t('rentMove.short'), icon: House, run: () => (moving.value = true) }] : []),
])
</script>

<template>
  <RowMenu :actions="actions" :sheet="{ title: t('utilitiesScreen.item.kind.housing') }">
    <li class="flex min-h-16 min-w-0 items-center gap-3 py-2" data-utility-row data-rent-month-row :data-state="overdue ? 'overdue' : status.kind">
      <div class="grid min-w-0 flex-1 gap-0.5">
        <RouterLink :to="here({ bill: props.period })" :class="[TEXT_LINK, 'truncate text-base font-medium']" data-utility-item>
          {{ t('utilitiesScreen.item.kind.housing') }}
        </RouterLink>
        <MonthPaidLine v-if="status.kind === 'paid'" :tx="status.tx" :account="props.account" :amount="status.amount" :currency="item.currency" />
        <p v-else-if="status.kind === 'due'" class="min-h-5 text-sm tabular-nums text-muted-foreground" data-utility-status>
          <span :class="overdue ? 'text-destructive' : 'text-warning'">{{ t(overdue ? 'utilityStatus.overdue' : 'utilityStatus.due') }}</span>
          <Money :amount="status.amount" :currency="item.currency" :decimals="0" />
          · {{ t('utilityStatus.until', { date: formatDayMonth(`${due}T12:00`) }) }}
        </p>
      </div>
      <span class="shrink-0" data-rent-menu data-tour="rent-move">
        <ActionMenu :actions="actions" :label="t('actions.more')" :sheet="{ title: t('utilitiesScreen.item.kind.housing') }" />
      </span>
    </li>
  </RowMenu>
  <RentMoveDialog v-model:open="moving" :item="item" />
</template>

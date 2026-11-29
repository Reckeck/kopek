<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, type RouteLocationRaw, useRouter } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import type { UiAction } from '@/shared/ui/context-menu'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { IconBadge } from '@/shared/ui/icon-badge'
import { scheduleText } from '@/shared/lib/planning'
import { useContacts } from '@/shared/api/queries'

import { mineEntity } from '@/widgets/automation-list'

import type { RegularRow } from '../lib/regular-rows'

/** A row of «Регулярные» / «Подписки» (board 481915): icon, name, when and how it books, the sum and `›`. */
/** `actions`: the row's own right-click actions (on/off, run now), after the automation card's. */
const props = defineProps<{ row: RegularRow; icon: Component; to: RouteLocationRaw; plain?: boolean; actions?: UiAction[] }>()
const { t } = useI18n()
const router = useRouter()

const when = computed(() => {
  const schedule = props.row.schedule
  if (schedule && 'monthly' in schedule) return t('regularScreen.row.monthly', { day: schedule.monthly.day })
  if (schedule && 'quarterly' in schedule) return scheduleText(schedule, t)
  if (schedule && 'weekly' in schedule) return t('regularScreen.row.weekly', { weekday: t(`schedule.weekday.${schedule.weekly.weekday}`) })
  if (schedule) return t('schedule.everyNDays', { days: schedule.every_n_days.days })
  const next = props.row.item.next_at
  return next ? t('regularScreen.row.monthly', { day: new Date(next).getDate() }) : ''
})
const contacts = useContacts()
/** «от ООО Ромашка» of an income, «→ ЖКХ» of a payment (Q76). */
const contact = computed(() => {
  const name = props.row.contactId ? contacts.data.value?.find((entry) => entry.id === props.row.contactId)?.name : ''
  if (!name) return ''
  return t(props.row.flow === 'income' ? 'automationCard.step.contact.topup' : 'automationCard.step.contact.payment', { name })
})
const subtitle = computed(() =>
  [when.value, props.plain ? '' : t(`regularScreen.mode.${props.row.mode}`), contact.value].filter(Boolean).join(' · '),
)
</script>

<template>
  <EntityMenu :target="mineEntity(props.row.item)" :title="props.row.item.name" :description="subtitle" :actions="props.actions"
    :open="() => void router.push(props.to)">
  <RouterLink
    :to="props.to"
    class="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
    data-regular-row
  >
    <IconBadge :icon="props.icon" size="md" />
    <span class="min-w-0 flex-1">
      <span class="block truncate text-base font-medium">{{ props.row.item.name }}</span>
      <span class="block text-sm text-muted-foreground">{{ subtitle }}</span>
    </span>
    <span class="shrink-0 text-base font-medium whitespace-nowrap">
      <template v-if="props.row.estimated">≈ </template>
      <Money
        :amount="props.row.item.amount ?? '0'"
        :currency="props.row.item.asset?.symbol ?? props.row.item.currency ?? undefined"
        :decimals="0"
        :flow="props.row.flow"
      />
    </span>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
  </RouterLink>
  </EntityMenu>
</template>

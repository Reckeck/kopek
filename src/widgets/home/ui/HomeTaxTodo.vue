<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { CalendarDays } from 'lucide-vue-next'

import { formatDayMonth, formatMoney, pluralForm } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

import { useTaxDue } from '../model/use-tax-due'

/**
 * A tax deadline within a week in «Нужно сделать» (board «Home — tax deadline», T135): what and by when, how many days,
 * the sum and whether it is set aside; «Оплатил» books the payment, «Позже» hides it until the next start, «Реквизиты»
 * opens «Мои реквизиты» in Settings. The payment goes to the single tax account (ЕНС).
 */
const { t, locale } = useI18n()
const router = useRouter()
const { todo, stores, paid, later } = useTaxDue()
const line = computed(() => {
  const item = todo.value
  if (!item) return ''
  const days = item.days === 0 ? t('homeTaxes.today') : t(`taxBoard.inDays.${pluralForm(item.days, locale.value)}`, { count: item.days })
  const store = stores.value[0]?.name
  const state = item.reserved ? (store ? t('homeTaxes.reservedOn', { store }) : t('taxBoard.reserved')) : t('taxBoard.notReserved')
  // money: plain — one line of the card: when, how much, and whether it is set aside
  return [days, formatMoney(item.left, { currency: 'rub', decimals: 0 }), state].join(' · ')
})
</script>

<template>
  <div v-if="todo" class="grid gap-3 px-4 py-3" data-home-todo data-home-tax-todo>
    <div class="flex items-center gap-3">
      <IconBadge :icon="CalendarDays" />
      <span class="grid min-w-0 flex-1 gap-0.5">
        <span class="text-base font-medium">
          {{ t('homeTaxes.dueBy', { kind: t(`taxBoard.kind.${todo.deadline.kind}`), date: formatDayMonth(todo.deadline.date) }) }}
        </span>
        <!-- money: plain — one line of the card: when, how much, and whether it is set aside -->
        <span class="text-sm text-muted-foreground">{{ line }}</span>
      </span>
    </div>
    <div class="grid grid-cols-3 gap-2">
      <Button size="sm" data-home-tax-todo-paid @click="paid">{{ t('homeTaxes.paid') }}</Button>
      <Button size="sm" variant="outline" data-home-tax-todo-later @click="later">{{ t('homeTaxes.sortLater') }}</Button>
      <Button size="sm" variant="ghost" data-home-tax-todo-requisites @click="router.push({ name: 'settings', query: { section: 'taxes' } })">
        {{ t('homeTaxes.requisites') }}
      </Button>
    </div>
    <p class="text-xs text-muted-foreground">{{ t('homeTaxes.ens') }}</p>
  </div>
</template>

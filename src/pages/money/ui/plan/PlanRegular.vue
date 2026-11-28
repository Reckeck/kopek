<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { Repeat } from 'lucide-vue-next'

import { MINE_KEY, mineEntity, useMineMenu } from '@/widgets/automation-list'
import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { Card } from '@/shared/ui/card'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { IconBadge } from '@/shared/ui/icon-badge'
import { SectionState } from '@/shared/ui/section-state'

import { regularFlow, regularItems } from '../../lib/plan-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Регулярные» (boards 439865, 439483): what books money on its own, with the day it comes and whether it asks first;
 * income in green. A row opens the automation's card, the head starts a new one.
 */
const { t } = useI18n()
const mine = useQuery({ queryKey: MINE_KEY, queryFn: () => call<MineItem[]>('list_my_automations') })
const rows = computed(() => regularItems(mine.data.value ?? []))
const router = useRouter()
const menuOf = useMineMenu()
/** A repeat opens «Регулярный платёж» on «Регулярные», as its row of Home's «Ближайшие 7 дней»; a scheme its card. */
const cardOf = (item: MineItem) =>
  item.kind === 'repeat' ? { name: 'money-regular', query: { edit: item.id } } : { name: 'automations', query: { card: item.id } }

const day = (item: MineItem) => (item.next_at ? new Date(item.next_at).getDate() : null)
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="plan-regular">
    <BudgetCardHeader
      :title="t('budgetScreen.regular')"
      :title-to="{ name: 'money-regular' }"
      :link="t('budgetScreen.add')"
      :to="{ name: 'money-regular', query: { edit: 'new' } }"
    />
    <SectionState
      :loading="mine.isPending.value"
      :error="mine.error.value"
      :empty="!rows.length"
      :empty-title="t('budgetScreen.noRegular')"
      :rows="3"
      skeleton="operations"
      @retry="mine.refetch()"
    >
      <ul class="divide-y divide-border">
        <!-- A right click (a long press on touch): the automation's actions, as in «Мои правила». -->
        <EntityMenu
          v-for="item in rows"
          :key="item.id"
          :target="mineEntity(item)"
          :title="item.name"
          :actions="menuOf(item)"
          :open="() => void router.push(cardOf(item))"
        >
        <li>
          <RouterLink
            :to="cardOf(item)"
            class="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none
              focus-visible:ring-inset"
            data-regular-row
          >
            <IconBadge :icon="Repeat" size="md" />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-base font-medium">{{ item.name }}</span>
              <span class="block text-sm text-muted-foreground">
                <template v-if="day(item)">{{ t('budgetScreen.dayOfMonth', { day: day(item) }) }} · </template>
                {{ item.asks ? t('budgetScreen.asksFirst') : t('budgetScreen.autopay') }}
              </span>
            </span>
            <Money
              class="shrink-0 text-base font-medium"
              :amount="item.amount ?? '0'"
              :currency="item.asset?.symbol ?? item.currency ?? undefined"
              :decimals="0"
              :flow="regularFlow(item)"
            />
          </RouterLink>
        </li>
        </EntityMenu>
      </ul>
    </SectionState>
  </Card>
</template>

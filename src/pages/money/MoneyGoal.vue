<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { GoalDelete } from '@/features/goal-delete'
import { GoalDialog, GoalTopUpDialog, useGoalPause } from '@/features/goal-edit'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'
import { Skeleton } from '@/shared/ui/skeleton'

import { useGoalView } from '@/widgets/budget-sheets'
import { TxCardHost } from '@/widgets/tx-card'
import GoalActions from './ui/goal/GoalActions.vue'
import GoalEditFiller from './ui/goal/GoalEditFiller.vue'
import GoalExpected from './ui/goal/GoalExpected.vue'
import GoalForecast from './ui/goal/GoalForecast.vue'
import GoalHero from './ui/goal/GoalHero.vue'
import GoalHistory from './ui/goal/GoalHistory.vue'

/**
 * A goal (phone 529264, desktop 995356), from «Бюджет › Цели» and every link to a goal: the card with the
 * projection, the pills, «Прогноз», «История» and the quiet delete, in one reading column (owner, 27.11). Deleting
 * goes back to the Budget page with «Отменить» in its toast.
 */
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const view = useGoalView(() => String(route.params.id ?? ''))
const entry = view.entry
const editOpen = ref(false)
const topUpOpen = ref(false)
const pause = useGoalPause()
const canTopUp = computed(() => Boolean(view.store.value && entry.value?.goal.active))
const deleted = () => void router.replace({ name: 'money' })
</script>

<template>
  <PageColumn v-if="entry" data-money-goal>
    <GoalHero :view="view" />
    <GoalActions
      :active="entry.goal.active"
      :can-top-up="canTopUp"
      :pausing="pause.isPending.value"
      @top-up="topUpOpen = true"
      @pause="pause.mutate(entry.goal)"
      @edit="editOpen = true"
    />
    <GoalExpected
      :store-ids="entry.goal.scope.store_ids"
      :saved="Number(entry.saved)"
      :target="Number(entry.goal.target_amount)"
      :currency="entry.goal.currency"
    />
    <GoalForecast :view="view" />
    <GoalHistory :view="view" />
    <GoalDelete
      quiet
      :progress="entry"
      :wallet="view.storeName.value"
      :filler="view.filler.value?.label ?? null"
      :label="t('goalScreen.delete')"
      class="h-11 w-full text-sm font-medium whitespace-normal"
      @deleted="deleted"
    />
    <GoalDialog v-model:open="editOpen" :goal="entry.goal" :saved="entry.saved">
      <template #extras><GoalEditFiller :filler="view.filler.value" /></template>
    </GoalDialog>
    <GoalTopUpDialog v-if="view.store.value" v-model:open="topUpOpen" :goal="entry.goal" :store-id="view.store.value" :saved="entry.saved" />
    <template #panel><TxCardHost /></template>
  </PageColumn>
  <PageColumn v-else-if="view.progress.isPending.value" data-money-goal-loading>
    <Skeleton class="h-120 rounded-xl" />
    <Skeleton class="h-48 rounded-xl" />
  </PageColumn>
  <SectionState v-else-if="view.progress.error.value" :error="view.progress.error.value" @retry="view.progress.refetch()" />
  <EmptyState v-else :title="t('goalScreen.missing')" :description="t('goalScreen.missingHint')">
    <Button as-child variant="outline"><RouterLink :to="{ name: 'money' }">{{ t('goalScreen.toPlan') }}</RouterLink></Button>
  </EmptyState>
</template>

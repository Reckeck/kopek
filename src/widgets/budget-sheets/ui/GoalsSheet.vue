<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { SaveShareDialog } from '@/features/automation-edit'
import { GoalDialog, GoalTopUpDialog } from '@/features/goal-edit'
import { call } from '@/shared/api/ipc'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { SectionState } from '@/shared/ui/section-state'

import { firstBehind } from '../lib/sheets-view'
import GoalSheetRow from './GoalSheetRow.vue'

/**
 * «Цели» (mockup «Бюджет — подменю»): every goal with its status chip — on schedule, behind by a sum, paused. The first
 * goal that is behind shows its projection and the buttons to top it up or to set up an auto-transfer; «Новая цель» opens
 * the goal's form. The month is the running one the progress is read for.
 */
defineProps<{ month: string }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const progress = useQuery({ queryKey: ['goal-progress'], queryFn: () => call<GoalProgress[]>('get_goal_progress'), enabled: open })
const goals = computed(() => progress.data.value ?? [])
const featured = computed(() => firstBehind(goals.value))
const topUpOpen = ref(false)
const autopayOpen = ref(false)
const createOpen = ref(false)
const walletOf = (entry: GoalProgress) => entry.goal.scope.store_ids[0] ?? null
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="budget-goals" :title="t('budgetSheets.goals.title')">
    <div data-budget-goals>
      <SectionState
        :loading="progress.isPending.value"
        :error="progress.error.value"
        :empty="!goals.length"
        :empty-title="t('budgetSheets.goals.none')"
        skeleton="list"
        compact
        @retry="progress.refetch()"
      >
        <div class="divide-y divide-border">
          <GoalSheetRow
            v-for="entry in goals"
            :key="entry.goal.id"
            :progress="entry"
            :featured="featured?.goal.id === entry.goal.id"
            :can-top-up="Boolean(walletOf(entry)) && entry.goal.active"
            @top-up="topUpOpen = true"
            @autopay="autopayOpen = true"
          />
        </div>
      </SectionState>
    </div>
    <template #footer>
      <Button data-goal-sheet-new @click="createOpen = true">{{ t('goal.new') }}</Button>
    </template>
    <GoalDialog v-model:open="createOpen" />
    <GoalTopUpDialog
      v-if="featured && walletOf(featured)"
      v-model:open="topUpOpen"
      :goal="featured.goal"
      :store-id="walletOf(featured) ?? ''"
      :saved="featured.saved"
    />
    <SaveShareDialog v-model:open="autopayOpen" :preset-goal="featured?.goal.id ?? ''" />
  </Dialog>
</template>

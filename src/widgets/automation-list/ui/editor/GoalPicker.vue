<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Workflow } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

import type { GoalCard } from '../../model/goal-kit'

/**
 * «+ Автоматизация» (spec automations-manager, D2, D3): a new automation starts from what it is for — four goal cards —
 * and the schemes are the one way further down, «Продвинутая автоматизация (схема) ›», onto the canvas.
 */
const props = defineProps<{ goals: readonly GoalCard[] }>()
const emit = defineEmits<{ pick: [goal: string] }>()
const { t } = useI18n()
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-2" data-goal-picker data-tour="automations-goals">
    <Button
      v-for="card in props.goals"
      :key="card.goal"
      variant="outline"
      size="block"
      class="gap-3 rounded-xl px-4 py-3"
      :data-goal-card="card.goal"
      @click="emit('pick', card.goal)"
    >
      <IconBadge :icon="card.icon" size="md" />
      <span class="grid min-w-0 flex-1">
        <span class="text-base font-medium">{{ t(card.titleKey) }}</span>
        <span class="text-sm text-muted-foreground">{{ t(card.hintKey) }}</span>
      </span>
      <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
    </Button>
    <Button as-child variant="ghost" size="block" class="gap-3 rounded-xl px-4 py-3 text-muted-foreground" data-goal-scheme>
      <RouterLink :to="{ name: 'workflow-new' }">
        <Workflow class="size-5 shrink-0" />
        <span class="min-w-0 flex-1 text-base">{{ t('automationsManager.advanced') }}</span>
        <ChevronRight class="size-4 shrink-0" />
      </RouterLink>
    </Button>
  </div>
</template>

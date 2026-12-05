<script setup lang="ts">
import { useGoalView } from '../model/use-goal-view'
import GoalChart from './GoalChart.vue'

/** The goal's projection of its page (saved, the needed and the current pace, the target line) inside the sheet. */
const props = defineProps<{ goalId: string }>()
const view = useGoalView(() => props.goalId)
</script>

<template>
  <GoalChart v-if="view.entry.value" :view="view" :height="190" />
</template>

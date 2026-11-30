<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

import type { UiAction } from '@/shared/ui/context-menu'

import type { AccountAutomation } from '../lib/account-automations'
import type { StandingLine } from '../lib/account-standing'
import AutomationRow from './AutomationRow.vue'
import StandingRow from './StandingRow.vue'

/** The rows of one group of the automations manager: its automations, or the app's own read-only lines. */
const props = defineProps<{
  group: { id: string; rows: AccountAutomation[]; standing: StandingLine[] }
  target: (item: MineItem) => RouteLocationRaw
  actions: (item: MineItem) => UiAction[]
  picked: (item: MineItem) => boolean
}>()
const standingKey = (line: StandingLine) => `${line.kind}-${line.kind === 'interest' ? line.storeId : line.propertyId}`
</script>

<template>
  <ul class="px-4 pb-1.5">
    <AutomationRow
      v-for="row in props.group.rows"
      :key="`${row.item.kind}-${row.item.id}`"
      :item="row.item"
      :via="row.via"
      :to="props.target(row.item)"
      :actions="props.actions(row.item)"
      :scheme="props.group.id === 'advanced'"
      :picked="props.picked(row.item)"
    />
    <StandingRow v-for="line in props.group.standing" :key="standingKey(line)" :line="line" />
  </ul>
</template>

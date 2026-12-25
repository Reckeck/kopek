<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { ChevronRight } from 'lucide-vue-next'

import { call } from '@/shared/api/ipc'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'
import { Button } from '@/shared/ui/button'
import { DetailPanelScroll } from '@/shared/ui/detail-panel'
import { SectionState } from '@/shared/ui/section-state'

import { goalOf } from './lib/goal-engine'
import type { AutomationGoal, AutomationKind } from './lib/goals'
import RegularGoalForm from './ui/RegularGoalForm.vue'
import RemindGoalForm from './ui/RemindGoalForm.vue'
import SchemeSteps from './ui/SchemeSteps.vue'
import SetAsideGoalForm from './ui/SetAsideGoalForm.vue'
import WatchGoalForm from './ui/WatchGoalForm.vue'

/**
 * One goal form (Q116, spec automations-manager D2/D6): a new automation by its `goal`, or an existing one
 * (`automationId` + `kind`) in the goal its engine record reads as; a scheme no goal can hold shows «Что будет происходить» (Q130) and offers
 * «Открыть в схеме ›».
 */
const props = defineProps<{
  goal: AutomationGoal | null
  automationId: string | null
  kind: AutomationKind | null
  account?: string | null
}>()
const emit = defineEmits<{ saved: [id: string]; close: [] }>()
const { t } = useI18n()

const scheme = computed(() => (props.automationId && props.kind === 'scheme' ? props.automationId : null))
const workflow = useQuery({
  // no placeholder: another scheme must not open in this one's form
  queryKey: computed(() => WORKFLOW_KEYS.one(scheme.value ?? '')),
  queryFn: () => call<Workflow>('get_workflow', { id: scheme.value }),
  enabled: computed(() => Boolean(scheme.value)),
})
const loaded = computed(() => (workflow.data.value?.id === scheme.value ? workflow.data.value : null))
/** The form shown: the new goal, or the one the stored automation is; `null` — a scheme for the canvas. */
const shown = computed<AutomationGoal | null>(() => {
  if (!props.automationId || !props.kind) return props.goal
  if (props.kind !== 'scheme') return goalOf(props.kind, null)?.goal ?? null
  return loaded.value ? (goalOf('scheme', loaded.value.graph)?.goal ?? null) : null
})
const waiting = computed(() => Boolean(scheme.value) && !loaded.value)
const formKey = computed(() => `${shown.value}:${props.automationId ?? 'new'}`)
/** The form shown; its «Удалить» is the host's «⋯» (step A's head): `remove()` deletes with undo and closes. */
const form = ref<{ remove: () => void } | null>(null)
defineExpose({ remove: () => form.value?.remove() })
const relay = {
  saved: (id: string) => emit('saved', id),
  close: () => emit('close'),
}
</script>

<template>
  <SectionState
    v-if="waiting"
    :loading="workflow.isPending.value"
    :error="workflow.error.value"
    :empty="false"
    @retry="workflow.refetch()"
  />
  <div v-else class="flex min-h-0 min-w-0 flex-1 flex-col gap-4" data-testid="automation-goal-form" :data-goal-shown="shown ?? 'scheme'">
    <RegularGoalForm
      v-if="shown === 'regular'"
      ref="form"
      :key="formKey"
      :automation-id="props.automationId"
      :account="props.account"
      @saved="relay.saved"
      @close="relay.close"
    />
    <SetAsideGoalForm
      v-else-if="shown === 'setAside'"
      ref="form"
      :key="formKey"
      :automation-id="props.automationId"
      :account="props.account"
      @saved="relay.saved"
      @close="relay.close"
    />
    <RemindGoalForm
      v-else-if="shown === 'remind'"
      ref="form"
      :key="formKey"
      :automation-id="props.automationId"
      :account="props.account"
      @saved="relay.saved"
      @close="relay.close"
    />
    <WatchGoalForm
      v-else-if="shown === 'watch'"
      ref="form"
      :key="formKey"
      :automation-id="props.automationId"
      :kind="props.kind"
      :account="props.account"
      @saved="relay.saved"
      @close="relay.close"
    />
    <DetailPanelScroll v-else>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-3 pb-4" data-goal-scheme-only>
      <SchemeSteps v-if="props.automationId && loaded" :automation-id="props.automationId" :graph="loaded.graph" />
      <p class="text-sm text-muted-foreground">{{ t('automationGoals.schemeOnly') }}</p>
      <Button v-if="props.automationId" as-child variant="outline" >
        <RouterLink :to="{ name: 'workflow-edit', params: { id: props.automationId } }" data-goal-open-scheme>
          {{ t('automationGoals.openScheme') }}<ChevronRight class="size-4" />
        </RouterLink>
      </Button>
    </div>
    </DetailPanelScroll>
  </div>
</template>

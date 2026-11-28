<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { CalendarClock, History, Pencil, Play, Trash2 } from 'lucide-vue-next'

import { AutomationBackdateDialog, AutomationCatchUpDialog, defaultFrom, localInputToIso, useMissed } from '@/features/automation-backdate'

import { AutomationSimulationDialog } from '@/features/automation-simulate'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import type { UiAction } from '@/shared/ui/context-menu'
import { SectionState } from '@/shared/ui/section-state'

import { useAutomationDetails } from '../model/use-automation-details'
import CardHero from './CardHero.vue'
import CardJournal from './CardJournal.vue'
import CardSteps from './CardSteps.vue'

/**
 * The body of a rule's card (boards 478859, 1032993): «Правило включено» with «Проверить» and «Выключить», «Что будет
 * происходить» (its «Когда / Тогда»), «Журнал» (its last runs); «Изменить», «Запустить сейчас», «Удалить» behind «⋯».
 * The phone's sheet and the desktop's detail panel both show it. `editRule` (the panel) opens a scheme's builder in
 * place instead of the rule page; a repeat changes in «Регулярный платёж».
 */
const props = defineProps<{ automationId: string; open: boolean; editRule?: (id: string) => void }>()
const emit = defineEmits<{ close: [] }>()
defineSlots<{ head(props: { title: string; menu: UiAction[] }): unknown }>()

const { t } = useI18n()
const router = useRouter()
const details = useAutomationDetails(
  () => props.automationId,
  () => props.open,
)
const card = details.current
const checkOpen = ref(false)
const confirmDelete = ref(false)
const backdateOpen = ref(false)
const catchUpOpen = ref(false)
/** «Догнать пропущенные (N)»: the missed days of a repeat since the 1st two months ago. */
const missedFrom = defaultFrom(new Date())
const missed = useMissed(() => (props.open && card.value?.kind === 'repeat' && card.value.schedule ? card.value.id : null), localInputToIso(missedFrom))
const missedCount = computed(() => (card.value?.kind === 'repeat' ? (missed.data.value?.length ?? 0) : 0))

function edit() {
  if (!card.value) return
  const { id, kind } = card.value
  if (kind !== 'repeat' && props.editRule) return props.editRule(id)
  emit('close')
  if (kind === 'repeat') void router.push({ name: 'money-regular', query: { edit: id } })
  else void router.push({ name: 'automation-rule', params: { id } })
}
function removeIt() {
  details.remove(() => {
    confirmDelete.value = false
    emit('close')
  })
}
const actions = computed<UiAction[]>(() => [
  { id: 'edit', label: t('actions.edit'), icon: Pencil, run: edit },
  { id: 'run', label: t('automationCard.runNow'), icon: Play, disabled: details.running.value, run: () => details.runNow() },
  { id: 'backdate', label: t('backdate.menu'), icon: History, run: () => (backdateOpen.value = true) },
  { id: 'catch-up', label: t('backdate.catchUpMenu', { count: missedCount.value }), icon: CalendarClock, hidden: !missedCount.value, run: () => (catchUpOpen.value = true) },
  { id: 'delete', label: t('actions.delete'), icon: Trash2, destructive: true, separated: true, run: () => (confirmDelete.value = true) },
])
</script>

<template>
  <slot name="head" :title="card?.name ?? t('automationCard.title')" :menu="card ? actions : []" />
  <SectionState :loading="details.card.isPending.value" :error="details.card.error.value" :empty="false" @retry="details.card.refetch()">
    <div v-if="card" class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-6 pt-1 pb-4 max-sm:flex-none max-sm:overflow-visible max-sm:px-4">
      <CardHero :card="card" :names="details.names" @check="checkOpen = true" @toggle="details.setActive(!card.active)" />
      <CardSteps :card="card" :names="details.names" :contact="details.contact.value" />
      <CardJournal :runs="card.runs" :automation-id="card.kind === 'repeat' ? card.id : null" :name="card.name" />
    </div>
  </SectionState>
  <ConfirmDialog
    v-if="card"
    v-model:open="confirmDelete"
    overlay="automation-delete"
    :title="t('actions.confirmDeleteNamed', { name: card.name })"
    :description="t('automationCard.deleteHint')"
    :pending="details.removing.value"
    @confirm="removeIt"
  />
  <AutomationBackdateDialog v-if="card" v-model:open="backdateOpen" :automation-id="card.id" :name="card.name" />
  <AutomationCatchUpDialog v-if="card" v-model:open="catchUpOpen" :automation-id="card.id" :name="card.name" :start="missedFrom" />
  <AutomationSimulationDialog v-if="card" v-model:open="checkOpen" :automation-id="card.id" :name="card.name" :inactive="!card.active" @enable="details.setActive(true)" />
</template>

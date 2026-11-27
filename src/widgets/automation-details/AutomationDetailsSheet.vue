<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ChevronLeft, Pencil, Play, Trash2 } from 'lucide-vue-next'

import { AutomationSimulationDialog } from '@/features/automation-simulate'
import { ActionMenu } from '@/shared/ui/action-menu'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { EntityBack } from '@/shared/ui/entity-link'
import { SectionState } from '@/shared/ui/section-state'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/shared/ui/sheet'
import { useIsPhone } from '@/shared/lib/phone'
import { cn } from '@/shared/lib/utils'

import { useAutomationDetails } from './model/use-automation-details'
import CardHero from './ui/CardHero.vue'
import CardJournal from './ui/CardJournal.vue'
import CardSteps from './ui/CardSteps.vue'

/**
 * A rule's card (boards 478859 phone, 1032993 desktop; «Automation — done»): a screen with «‹» on a phone, a drawer
 * on the right on a computer. The head says whether it is on and when it fires, with «Проверить» (the check on the
 * past) and «Выключить»; then «Что будет происходить» and «Журнал». What the board has no place for — change it,
 * run it now, delete it — sits behind the head's «⋯». A repeat changes in «Регулярный платёж».
 */
const props = defineProps<{ automationId: string | null }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const router = useRouter()
const phone = useIsPhone()
const details = useAutomationDetails(
  () => props.automationId,
  () => open.value,
)
const card = details.current
const checkOpen = ref(false)
const confirmDelete = ref(false)

function edit() {
  if (!card.value) return
  const { id, kind } = card.value
  open.value = false
  if (kind === 'repeat') void router.push({ name: 'money-regular', query: { edit: id } })
  else void router.push({ name: 'automation-rule', params: { id } })
}
function removeIt() {
  details.remove(() => {
    confirmDelete.value = false
    open.value = false
  })
}
const actions = computed<UiAction[]>(() => [
  { id: 'edit', label: t('actions.edit'), icon: Pencil, run: edit },
  { id: 'run', label: t('automationCard.runNow'), icon: Play, disabled: details.running.value, run: () => details.runNow() },
  { id: 'delete', label: t('actions.delete'), icon: Trash2, destructive: true, separated: true, run: () => (confirmDelete.value = true) },
])
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent overlay="entity-automation" side="right" :hide-close="phone" class="flex w-full flex-col gap-0 p-0 max-sm:overflow-y-auto sm:max-w-[480px]" data-automation-card
      :data-entity-card="props.automationId ? `automation:${props.automationId}` : undefined"
    >
      <header :class="cn('flex shrink-0 items-center gap-1', phone ? 'h-14 px-2' : 'px-6 pt-5 pb-3 pe-12')">
        <Button v-if="phone" variant="ghost" size="icon" class="touch-hit" :aria-label="t('actions.close')" @click="open = false">
          <ChevronLeft class="size-5" />
        </Button>
        <SheetTitle :class="cn('min-w-0 flex-1 truncate font-semibold', phone ? 'text-xl' : 'text-lg')">
          {{ card?.name ?? t('automationCard.title') }}
        </SheetTitle>
        <SheetDescription class="sr-only">{{ t('automationCard.subtitle') }}</SheetDescription>
        <ActionMenu v-if="card" :actions="actions" :label="t('automations.actions')" data-automation-card-actions />
      </header>

      <EntityBack class="mx-4 mb-1" />
      <SectionState :loading="details.card.isPending.value" :error="details.card.error.value" :empty="false" @retry="details.card.refetch()">
        <div v-if="card" class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-6 pt-1 pb-4 max-sm:flex-none max-sm:overflow-visible max-sm:px-4">
          <CardHero :card="card" :names="details.names" @check="checkOpen = true" @toggle="details.setActive(!card.active)" />
          <CardSteps :card="card" :names="details.names" />
          <CardJournal :runs="card.runs" :automation-id="card.kind === 'repeat' ? card.id : null" :name="card.name" />
        </div>
      </SectionState>
    </SheetContent>
  </Sheet>
  <ConfirmDialog
    v-if="card"
    v-model:open="confirmDelete"
    overlay="automation-delete"
    :title="t('actions.confirmDeleteNamed', { name: card.name })"
    :description="t('automationCard.deleteHint')"
    :pending="details.removing.value"
    @confirm="removeIt"
  />
  <AutomationSimulationDialog v-if="card" v-model:open="checkOpen" :automation-id="card.id" :name="card.name" :inactive="!card.active" @enable="details.setActive(true)" />
</template>

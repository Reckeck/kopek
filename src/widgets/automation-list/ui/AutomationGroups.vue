<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { AutomationBackdateDialog } from '@/features/automation-backdate'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { StandingLine } from '../lib/account-standing'
import { useAutomationsManager } from '../model/use-account-automations'
import { editorQuery } from '../model/use-automation-editor'
import { useMineMenu } from '../model/use-mine-menu'
import AutomationGroupRows from './AutomationGroupRows.vue'

/**
 * The list of the automations manager by what each one does (spec automations-manager, «List»; Q128 — one list on
 * «Автоматизации» and on an account's page): empty groups hidden, rows from the shared `AutomationRow`, and «Что
 * делает приложение» (deposit interest, utility bills) as read-only `StandingRow`s. A row opens its editor at once on
 * the page it is on (D6, `?edit=<id>&kind=`, the page hosts `AutomationEditorHost`); a hand-built scheme opens on its
 * canvas (D3). `account` ('' — all) narrows every group, the app's own lines too. `compact` (the account page's card):
 * the groups are headed parts of one card, the empty state is the card's own (`#empty`).
 */
const props = defineProps<{ account: string; compact?: boolean }>()
defineSlots<{ empty?(): unknown }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { list, view, hand, pending } = useAutomationsManager(toRef(() => props.account))
const groups = computed(() => [
  ...view.value.groups.map((group) => ({ id: group.id, rows: group.rows, standing: [] as StandingLine[] })),
  ...(view.value.standing.length ? [{ id: 'app' as const, rows: [], standing: view.value.standing }] : []),
])

const target = (item: MineItem) =>
  hand.value?.has(item.id) ? { name: 'workflow-edit', params: { id: item.id } } : { query: { ...route.query, ...editorQuery(item) } }
const picked = (item: MineItem) => route.query.edit === item.id

/** «Задним числом…» from a row's menu; «Изменить расписание» of its dialog opens the row's editor. */
const backdating = ref<MineItem | null>(null)
const backdateOpen = ref(false)
const menuOf = useMineMenu((item) => {
  backdating.value = item
  backdateOpen.value = true
})
const editBackdating = () => {
  if (backdating.value) void router.push(target(backdating.value))
}
</script>

<template>
  <SectionState
    :loading="pending"
    :error="list.error.value"
    :empty="!view.count"
    :empty-title="t(props.compact ? 'accountAutomations.empty' : 'automations.mine.empty.title')"
    :empty-description="t(props.compact ? 'accountAutomations.emptyHint' : 'automationsManager.empty')"
    :rows="props.compact ? 2 : 4"
    :compact="props.compact"
    @retry="list.refetch()"
  >
    <template v-if="$slots.empty" #empty><slot name="empty" /></template>
    <div v-if="props.compact" class="grid" data-automation-groups>
      <section v-for="group in groups" :key="group.id" :data-automation-group="group.id">
        <h2 class="px-4 pt-3 text-sm font-medium text-muted-foreground">{{ t(`automationsManager.group.${group.id}`) }}</h2>
        <AutomationGroupRows :group="group" :target="target" :actions="menuOf" :picked="picked" />
      </section>
    </div>
    <div v-else class="grid gap-4" data-tour="automations-list" data-automation-groups>
      <template v-for="group in groups" :key="group.id">
        <Card v-if="group.id === 'app'" flush class="overflow-hidden" data-automation-group="app" data-tour="automations-app">
          <h2 class="px-4 pt-4 pb-1 text-base font-medium">{{ t('automationsManager.group.app') }}</h2>
          <AutomationGroupRows :group="group" :target="target" :actions="menuOf" :picked="picked" />
        </Card>
        <Card v-else flush class="overflow-hidden" :data-automation-group="group.id">
          <h2 class="px-4 pt-4 pb-1 text-base font-medium">{{ t(`automationsManager.group.${group.id}`) }}</h2>
          <AutomationGroupRows :group="group" :target="target" :actions="menuOf" :picked="picked" />
        </Card>
      </template>
    </div>
  </SectionState>
  <AutomationBackdateDialog
    v-if="backdating"
    v-model:open="backdateOpen"
    :automation-id="backdating.id"
    :name="backdating.name"
    :edit-schedule="editBackdating"
  />
</template>

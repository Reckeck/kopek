<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { AutomationRow, StandingRow, useAccountAutomations, useAccountFilter, useAccountStanding, useMineMenu } from '@/widgets/automation-list'
import { AutomationBackdateDialog } from '@/features/automation-backdate'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { groupAutomations } from '../../lib/automation-groups'
import { editorQuery } from '../../model/use-automation-editor'

/**
 * The list of «Автоматизации» by what each one does (spec automations-manager, «List»): one card per group, empty
 * groups hidden, rows from the shared `AutomationRow`, and «Что делает приложение» (deposit interest, utility bills)
 * as read-only `StandingRow`s. A row opens its editor at once (D6, `?edit=<id>&kind=`); a hand-built scheme opens
 * on its canvas (D3). The «Счёт» chip (`?account=`) narrows every group, the app's own lines too.
 */
/** `schemes`: the hand-built ones, `null` while they are read (the list waits for them, rule 17). */
const props = defineProps<{ schemes: ReadonlySet<string> | null }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const account = useAccountFilter()
const { list, rows, pending } = useAccountAutomations(account)
const standing = useAccountStanding(account)
const hand = computed<ReadonlySet<string>>(() => props.schemes ?? new Set())
const groups = computed(() => groupAutomations(rows.value, hand.value))

const target = (item: MineItem) =>
  hand.value.has(item.id) ? { name: 'workflow-edit', params: { id: item.id } } : { query: { ...route.query, ...editorQuery(item) } }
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
const standingKey = (line: (typeof standing.value)[number]) => `${line.kind}-${line.kind === 'interest' ? line.storeId : line.propertyId}`
</script>

<template>
  <SectionState
    :loading="pending || props.schemes === null"
    :error="list.error.value"
    :empty="!rows.length && !standing.length"
    :empty-title="t('automations.mine.empty.title')"
    :empty-description="t('automationsManager.empty')"
    :rows="4"
    @retry="list.refetch()"
  >
    <div class="grid gap-4" data-tour="automations-list">
      <Card v-for="group in groups" :key="group.id" flush class="overflow-hidden" :data-automation-group="group.id">
        <h2 class="px-4 pt-4 pb-1 text-base font-medium">{{ t(`automationsManager.group.${group.id}`) }}</h2>
        <ul class="px-4 pb-1.5">
          <AutomationRow
            v-for="row in group.rows"
            :key="`${row.item.kind}-${row.item.id}`"
            :item="row.item"
            :via="row.via"
            :to="target(row.item)"
            :actions="menuOf(row.item)"
            :scheme="group.id === 'advanced'"
            :picked="picked(row.item)"
          />
        </ul>
      </Card>
      <Card v-if="standing.length" flush class="overflow-hidden" data-automation-group="app" data-tour="automations-app">
        <h2 class="px-4 pt-4 pb-1 text-base font-medium">{{ t('automationsManager.group.app') }}</h2>
        <ul class="px-4 pb-1.5">
          <StandingRow v-for="line in standing" :key="standingKey(line)" :line="line" />
        </ul>
      </Card>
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

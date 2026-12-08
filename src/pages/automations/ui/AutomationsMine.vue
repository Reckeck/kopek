<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Clock, Download, GraduationCap, MoreHorizontal, Plus, Variable } from 'lucide-vue-next'

import { AutomationEditorHost, AutomationGroups, pickerQuery, useAccountFilter } from '@/widgets/automation-list'
import { StoreNodeSelect } from '@/entities/store'
import { WORKFLOW_LESSONS, lessonsDone } from '@/entities/workflow'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { PageColumn } from '@/shared/ui/page-container'
import { useStoreTree } from '@/shared/api/queries'
import { useIsPhone } from '@/shared/lib/phone'
import { flattenStoreTree } from '@/shared/lib/store-tree'

import { GOAL_KIT } from '../model/goal-kit'

/**
 * «Автоматизации» (spec automations-manager, owner 29.11): one entry «+ Автоматизация» (the goal picker, `?new=`) and
 * «⋯» (the journal, the lessons, the scheme tools); the «Счёт: …» chip (`?account=`, Q103); the list by groups. The
 * list, the picker, a goal's form and a row's editor (`?edit=<id>&kind=`, D6) are the automations manager's (Q128,
 * shared with the account page); the editor opens in the detail panel on a desktop and in a bottom sheet on a phone.
 * No banner of waiting runs (D4): their questions live in Home «Нужно сделать».
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const phone = useIsPhone()
const account = useAccountFilter()
const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived || node.store.id === account.value))

const open = (patch: Record<string, string | undefined>) => void router.replace({ query: { ...route.query, ...patch } })
const create = () => open(pickerQuery())
const lessons = computed(() => ({ done: lessonsDone().length, total: WORKFLOW_LESSONS.length }))

const more = computed<UiAction[]>(() => [
  { id: 'journal', label: t('automations.tab.journal'), icon: Clock, run: () => void router.push({ name: 'automations-journal' }) },
  { id: 'lessons', label: t('fewerPages.lessons', lessons.value), icon: GraduationCap, run: () => open({ lessons: '1' }) },
  { id: 'import', label: t('automations.mine.import'), icon: Download, separated: true, run: () => open({ import: '1' }) },
  { id: 'vars', label: t('workflow.tab.vars'), icon: Variable, run: () => open({ vars: '1' }) },
])
</script>

<template>
  <PageColumn data-mine-page>
    <!-- One row of one height (owner, 29.11): «+ Автоматизация» takes the width, «⋯» is a square of its height. -->
    <div class="flex gap-2">
      <Button class="min-w-0 flex-1 px-3" data-mine-create data-tour="automations-create" @click="create">
        <Plus class="size-5" />{{ t('automationsManager.create') }}
      </Button>
      <span data-tour="automations-more">
        <ActionMenu :actions="more" :label="t('automations.actions')">
          <template #trigger="{ open: openMenu }">
            <Button variant="outline" size="icon" :aria-label="t('automations.actions')" data-mine-more @click="openMenu">
              <MoreHorizontal class="size-4" />
            </Button>
          </template>
        </ActionMenu>
      </span>
    </div>
    <div class="flex min-w-0" data-mine-account-filter data-tour="automations-account-filter">
      <StoreNodeSelect
        v-model="account"
        variant="chip"
        size="sm"
        :nodes="nodes"
        :prefix="t('accountAutomations.chipPrefix')"
        :empty-label="t('accountAutomations.anyAccount')"
        :placeholder="t('accountAutomations.anyAccount')"
      />
    </div>
    <AutomationGroups :account="account" />
    <AutomationEditorHost v-if="phone" :kit="GOAL_KIT" :account="account || null" phone />
    <template v-if="!phone" #panel>
      <AutomationEditorHost :kit="GOAL_KIT" :account="account || null" :phone="false" />
    </template>
  </PageColumn>
</template>

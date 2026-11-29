<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { BellRing, ChevronRight, Clock, Download, GraduationCap, Info, MoreHorizontal, Plus, Variable } from 'lucide-vue-next'

import { AutomationDetailsPanel } from '@/widgets/automation-details'
import { AutomationList, useAccountFilter, useMine } from '@/widgets/automation-list'
import { StoreNodeSelect } from '@/entities/store'
import { WORKFLOW_LESSONS, lessonsDone } from '@/entities/workflow'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { PageColumn } from '@/shared/ui/page-container'
import { useStoreTree } from '@/shared/api/queries'
import { useIsPhone } from '@/shared/lib/phone'
import { flattenStoreTree } from '@/shared/lib/store-tree'

import { useHandSchemes } from '../model/use-hand-schemes'
import { useWaiting } from '../model/use-waiting'
import RulePanel from './RulePanel.vue'

/**
 * «Правила и схемы» (boards 485768 desktop, 483917 phone; owner, 28.11). One column, the same order on both:
 * «Новое правило» · «Из шаблона» (a sheet, `?templates=1`) · «⋯» (import, variables, the journal, the price alerts);
 * «N ждёт вашего решения» only when something waits; the «Счёт: …» chip (`?account=`, Q103); ONE list «Мои автоматизации» (rules and schemes once each, a
 * hand-built scheme marked); a row «Уроки · N из 6 ›» (a sheet, `?lessons=1`). On a desktop a row opens its card in the
 * detail panel (`?card=`), «Новое правило» and «Изменить» the builder there (`?rule=new` / `?rule=<id>`); a phone opens
 * the card as a sheet and the builder as its page. The builder is never on the page itself.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const phone = useIsPhone()
const waiting = useWaiting()
const schemes = useHandSchemes()
/** The lessons row waits for the list, so the rows above it never push it down while they load (rule 17). */
const mine = useMine()
/** «Счёт: …» (Q103): `?account=` leaves the automations of that account and its sub-accounts. */
const account = useAccountFilter()
const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived || node.store.id === account.value))

const query = (key: string) => (typeof route.query[key] === 'string' ? (route.query[key] as string) : null)
const ruleId = computed(() => query('rule'))
const cardId = computed(() => (ruleId.value ? null : query('card')))
const open = (patch: Record<string, string | undefined>) => void router.replace({ query: { ...route.query, ...patch } })
/** A new rule starts on the account the «Счёт: …» chip shows (Q113): the panel reads `?account=` beside it, the phone page gets it. */
const create = () =>
  phone.value
    ? void router.push({ name: 'automation-rule', query: account.value ? { account: account.value } : {} })
    : open({ card: undefined, rule: 'new' })
/** «Изменить» in the card: a builder rule opens in the panel, a hand-built scheme in the node editor. */
const editRule = (id: string) =>
  schemes.value.has(id) ? void router.push({ name: 'workflow-edit', params: { id } }) : open({ card: undefined, rule: id })
const lessons = computed(() => ({ done: lessonsDone().length, total: WORKFLOW_LESSONS.length }))

const more = computed<UiAction[]>(() => [
  { id: 'import', label: t('automations.mine.import'), icon: Download, run: () => open({ import: '1' }) },
  { id: 'vars', label: t('workflow.tab.vars'), icon: Variable, run: () => open({ vars: '1' }) },
  { id: 'journal', label: t('automations.tab.journal'), icon: Clock, separated: true, run: () => void router.push({ name: 'automations-journal' }) },
  { id: 'alerts', label: t('automations.tab.alerts'), icon: BellRing, run: () => void router.push({ name: 'automations-alerts' }) },
])
const journal = { name: 'automations-journal', query: { show: 'waiting' } }
</script>

<template>
  <PageColumn data-mine-page>
    <!-- One row of one height (owner, 29.11): the two text buttons share the width, «⋯» is a square outline of their height. -->
    <!--
      One height for the whole row (owner, 29.11). Wide: the two text buttons share the width, «⋯» beside them. A narrow
      column (the rule panel open): «Новое правило · ⋯» on top, «Из шаблона» under them at full width — no word is cut.
    -->
    <div class="@container">
      <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2 @min-[22rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <Button class="col-start-1 row-start-1 px-3" data-mine-create data-tour="automations-create" @click="create">
          <Plus class="size-5" />{{ t('automations.mine.newRule') }}
        </Button>
        <Button
          variant="outline"
          class="col-span-2 col-start-1 row-start-2 px-3 @min-[22rem]:col-span-1 @min-[22rem]:col-start-2 @min-[22rem]:row-start-1"
          data-mine-templates
          @click="open({ templates: '1' })"
        >
          {{ t('fewerPages.templates.open') }}
        </Button>
        <span class="col-start-2 row-start-1 @min-[22rem]:col-start-3" data-tour="automations-import">
          <ActionMenu :actions="more" :label="t('automations.actions')">
            <template #trigger="{ open: openMenu }">
              <Button variant="outline" size="icon" :aria-label="t('automations.actions')" @click="openMenu"><MoreHorizontal class="size-4" /></Button>
            </template>
          </ActionMenu>
        </span>
      </div>
    </div>
    <div v-if="waiting" class="flex items-center gap-3 rounded-lg bg-muted px-4 py-3 text-sm" data-mine-waiting>
      <Info class="size-5 shrink-0 text-muted-foreground" />
      <span class="min-w-0 flex-1">{{ t('automations.mine.waiting', waiting) }}</span>
      <RouterLink :to="journal" class="shrink-0 font-medium">{{ t('automations.mine.open') }}</RouterLink>
    </div>
    <div v-if="waiting !== null" class="flex min-w-0" data-mine-account-filter data-tour="automations-account-filter">
      <StoreNodeSelect
        v-model="account"
        variant="chip"
        :nodes="nodes"
        :prefix="t('accountAutomations.chipPrefix')"
        :empty-label="t('accountAutomations.anyAccount')"
        :placeholder="t('accountAutomations.anyAccount')"
      />
    </div>
    <AutomationList v-if="waiting !== null" :schemes="schemes" />
    <Button
      v-if="waiting !== null && !mine.list.isPending.value"
      as-child
      variant="ghost"
      size="block"
      class="justify-start gap-3 rounded-xl border border-border px-4"
      data-tour="workflow-lessons"
    >
      <RouterLink :to="{ query: { ...route.query, lessons: '1' } }" data-mine-lessons>
        <GraduationCap class="size-5 shrink-0 text-muted-foreground" />
        <span class="min-w-0 flex-1 truncate">{{ t('fewerPages.lessons', lessons) }}</span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </RouterLink>
    </Button>
    <template v-if="!phone" #panel>
      <RulePanel v-if="ruleId" />
      <AutomationDetailsPanel v-else-if="cardId" :automation-id="cardId" :edit-rule="editRule" @close="open({ card: undefined })" />
    </template>
  </PageColumn>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { BellRing, ChevronRight, Clock, Download, GraduationCap, Info, Plus, Variable } from 'lucide-vue-next'

import { AutomationDetailsPanel } from '@/widgets/automation-details'
import { AutomationList, useMine } from '@/widgets/automation-list'
import { WORKFLOW_LESSONS, lessonsDone } from '@/entities/workflow'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { PageColumn } from '@/shared/ui/page-container'
import { useIsPhone } from '@/shared/lib/phone'

import { useHandSchemes } from '../model/use-hand-schemes'
import { useWaiting } from '../model/use-waiting'
import RulePanel from './RulePanel.vue'

/**
 * «Правила и схемы» (boards 485768 desktop, 483917 phone; owner, 28.11). One column, the same order on both:
 * «Новое правило» · «Из шаблона» (a sheet, `?templates=1`) · «⋯» (import, variables, the journal, the price alerts);
 * «N ждёт вашего решения» only when something waits; ONE list «Мои автоматизации» (rules and schemes once each, a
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

const query = (key: string) => (typeof route.query[key] === 'string' ? (route.query[key] as string) : null)
const ruleId = computed(() => query('rule'))
const cardId = computed(() => (ruleId.value ? null : query('card')))
const open = (patch: Record<string, string | undefined>) => void router.replace({ query: { ...route.query, ...patch } })
const create = () => (phone.value ? void router.push({ name: 'automation-rule' }) : open({ card: undefined, rule: 'new' }))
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
    <div class="flex items-center gap-2">
      <Button class="min-w-0 max-md:flex-1" data-mine-create data-tour="automations-create" @click="create">
        <Plus class="size-5" />{{ t('automations.mine.newRule') }}
      </Button>
      <Button variant="outline" class="min-w-0 max-md:flex-1" data-mine-templates @click="open({ templates: '1' })">
        <Plus class="size-5 max-md:hidden" />{{ t('fewerPages.templates.open') }}
      </Button>
      <span class="md:ml-auto" data-tour="automations-import"><ActionMenu :actions="more" :label="t('automations.actions')" /></span>
    </div>
    <div v-if="waiting" class="flex items-center gap-3 rounded-lg bg-muted px-4 py-3 text-sm" data-mine-waiting>
      <Info class="size-5 shrink-0 text-muted-foreground" />
      <span class="min-w-0 flex-1">{{ t('automations.mine.waiting', waiting) }}</span>
      <RouterLink :to="journal" class="shrink-0 font-medium">{{ t('automations.mine.open') }}</RouterLink>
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
      <RulePanel v-if="ruleId" :key="`rule-${ruleId}`" />
      <AutomationDetailsPanel v-else-if="cardId" :key="`card-${cardId}`" :automation-id="cardId" :edit-rule="editRule" @close="open({ card: undefined })" />
    </template>
  </PageColumn>
</template>

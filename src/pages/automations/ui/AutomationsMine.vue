<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Clock, Download, FlaskConical, Info, Plus, Variable } from 'lucide-vue-next'

import { AutomationSimulationDialog } from '@/features/automation-simulate'
import { AutomationList } from '@/widgets/automation-list'
import { RuleActions, RuleLocked, RuleSummary, RuleThenCard, RuleWhenCard, useRuleEditor, useRuleWords } from '@/widgets/rule-editor'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button, buttonVariants } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { useIsPhone } from '@/shared/lib/phone'

import { MORE_TABS, TAB_ROUTE } from '../model/automation-tabs'
import { useWaiting } from '../model/use-waiting'

/**
 * «Автоматизации» (boards 485768 desktop, 483917 phone): «Мои правила», the way to a new rule and to
 * its ready-made starts, the runs that wait for a «да». On a desktop the rule editor sits beside the
 * list: «Когда» and «Тогда» on the left, the sentence and «Сохранить» under the list; a scheme picked
 * in the list (`?rule=<id>`) loads into it, «Новое правило» clears it. The desktop board has no place
 * for the waiting banner: it sits above «Мои правила». On a phone the rule has its own page. Schemes,
 * reminders, alerts, sources, variables, import and the check sit behind the phone's «⋯»; the desktop
 * board's toolbar has only «Новое правило», «Шаблоны» and «Журнал».
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const phone = useIsPhone()
const waiting = useWaiting()
const simulateOpen = ref(false)

const ruleId = computed(() => (typeof route.query.rule === 'string' ? route.query.rule : null))
const editor = useRuleEditor(ruleId)
const words = useRuleWords(editor.rule)
const pick = (id: string | undefined) => void router.replace({ query: { ...route.query, rule: id } })
const create = () => (phone.value ? void router.push({ name: 'automation-rule' }) : pick(undefined))
const templates = () => void router.push({ name: 'automations-templates' })
const save = () => editor.save((saved) => pick(saved.id))
const open = (query: Record<string, string>) => void router.replace({ query: { ...route.query, ...query } })

const more = computed<UiAction[]>(() => [
  ...MORE_TABS.map((tab) => ({
    id: tab,
    label: t(`automations.tab.${tab}`),
    hint: t(`automations.hint.${tab}`),
    opens: true,
    run: () => void router.push({ name: TAB_ROUTE[tab] }),
  })),
  { id: 'vars', label: t('workflow.tab.vars'), icon: Variable, separated: true, run: () => open({ vars: '1' }) },
  { id: 'import', label: t('automations.mine.import'), icon: Download, run: () => open({ import: '1' }) },
  { id: 'simulate', label: t('simulation.open'), icon: FlaskConical, run: () => (simulateOpen.value = true) },
])
const journal = { name: 'automations-journal', query: { show: 'waiting' } }
</script>

<template>
  <div v-if="phone" class="grid gap-4">
    <div class="flex items-start gap-2">
      <p class="min-w-0 flex-1 text-sm text-muted-foreground">{{ t('automations.mine.lead') }}</p>
      <span data-tour="automations-import"><ActionMenu :actions="more" :label="t('automations.actions')" /></span>
    </div>
    <AutomationList journal-link />
    <div class="grid grid-cols-2 gap-2">
      <Button size="lg" class="h-11 rounded-xl px-4" data-mine-create data-tour="automations-create" @click="create">
        <Plus class="size-5" />
        {{ t('automations.mine.newRule') }}
      </Button>
      <Button size="lg" variant="outline" class="h-11 rounded-xl px-4" data-mine-templates @click="templates">{{ t('automations.mine.templates') }}</Button>
    </div>
    <div v-if="waiting" class="flex items-center gap-3 rounded-lg bg-muted px-4 py-3 text-sm" data-mine-waiting>
      <Info class="size-5 shrink-0 text-muted-foreground" />
      <span class="min-w-0 flex-1">{{ t('automations.mine.waiting', waiting) }}</span>
      <RouterLink :to="journal" class="shrink-0 font-medium">{{ t('automations.mine.open') }}</RouterLink>
    </div>
  </div>
  <div v-else class="grid grid-cols-2 items-start gap-6">
    <div class="grid gap-6">
      <div class="flex flex-wrap items-center gap-2">
        <Button data-mine-create data-tour="automations-create" @click="create">
          <Plus class="size-5" />
          {{ t('automations.mine.newRule') }}
        </Button>
        <Button variant="outline" data-mine-templates @click="templates">{{ t('automations.mine.templates') }}</Button>
        <RouterLink :to="{ name: 'automations-journal' }" :class="buttonVariants({ variant: 'ghost' })" data-mine-journal>
          <Clock class="size-5" />
          {{ t('automations.tab.journal') }}
        </RouterLink>
      </div>
      <RuleLocked v-if="editor.locked.value" />
      <template v-else>
        <RuleWhenCard v-model="editor.rule.value" :words="words" :disabled="editor.loading.value" />
        <RuleThenCard v-model="editor.rule.value" :words="words" :disabled="editor.loading.value" ask />
      </template>
    </div>
    <div class="grid gap-6">
      <div v-if="waiting" class="flex items-center gap-3 rounded-lg bg-muted p-4 text-sm" data-mine-waiting>
        <Info class="size-5 shrink-0 text-muted-foreground" />
        <span class="min-w-0 flex-1">{{ t('automations.mine.waiting', waiting) }}</span>
        <RouterLink :to="journal" class="shrink-0 font-medium">{{ t('automations.mine.open') }}</RouterLink>
      </div>
      <AutomationList in-place />
      <RuleSummary v-if="!editor.locked.value" :text="words.summary.value" />
      <RuleActions
        :locked="editor.locked.value"
        :saving="editor.saving.value"
        :checking="editor.checking.value"
        scheme
        @save="save"
        @check="editor.check"
        @scheme="editor.openScheme"
      />
    </div>
  </div>
  <AutomationSimulationDialog v-model:open="simulateOpen" :automation-id="null" name="" />
</template>

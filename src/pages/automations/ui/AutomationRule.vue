<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { RuleActions, RuleAskCard, RuleLocked, RuleSummary, RuleThenCard, RuleWhenCard, useRuleEditor, useRuleWords } from '@/widgets/rule-editor'
import { useIsPhone } from '@/shared/lib/phone'

/**
 * «Правило» (boards 484035 phone, 1030590 desktop): a rule on its own page — «Когда», «Тогда»,
 * «Спрашивать «да»», the rule in one sentence, «Сохранить» / «Проверить». «Ещё условие» and «Ещё
 * действие» open the scheme: the rows hold one event and one action. `/automations/rule` is a new rule.
 */
const route = useRoute()
const router = useRouter()
const phone = useIsPhone()
const ruleId = computed(() => (typeof route.params.id === 'string' && route.params.id ? route.params.id : null))
/** `?account=`: a new rule starts on that wallet (the «Счёт: …» filter of the list, Q113). */
const editor = useRuleEditor(ruleId, () => (typeof route.query.account === 'string' ? route.query.account : null))
const words = useRuleWords(editor.rule)
/** Drawn once the saved rule, the wallets and the categories are read: no defaults first, no rows that grow (Q67). */
const ready = computed(() => !editor.loading.value && words.ready.value)
// «Сохранить» → the list of «Автоматизации» with the rule open in its editor (Q116, D6).
const save = () => editor.save((saved) => void router.replace({ name: 'automations', query: { edit: saved.id, kind: 'scheme' } }))
</script>

<template>
  <div v-if="ready" :class="phone ? 'grid gap-4' : 'grid grid-cols-2 items-start gap-6'" data-rule-page>
    <RuleLocked v-if="editor.locked.value" />
    <RuleWhenCard v-else v-model="editor.rule.value" :words="words" :disabled="editor.loading.value" extras @more="editor.openScheme" />
    <div :class="phone ? 'grid gap-4' : 'grid gap-6'">
      <template v-if="!editor.locked.value">
        <RuleThenCard v-model="editor.rule.value" :words="words" :disabled="editor.loading.value" extras @more="editor.openScheme" />
        <RuleAskCard v-model="editor.rule.value.asks" :disabled="editor.loading.value" />
        <RuleSummary :text="words.summary.value" />
      </template>
      <RuleActions
        :locked="editor.locked.value"
        :saving="editor.saving.value"
        :checking="editor.checking.value"
        @save="save"
        @check="editor.check"
        @scheme="editor.openScheme"
      />
    </div>
  </div>
</template>

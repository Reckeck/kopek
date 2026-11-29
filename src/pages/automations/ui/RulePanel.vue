<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { RuleActions, RuleLocked, RuleSummary, RuleThenCard, RuleWhenCard, useRuleEditor, useRuleWords } from '@/widgets/rule-editor'
import { Button } from '@/shared/ui/button'
import { DetailPanel } from '@/shared/ui/detail-panel'

/**
 * The rule editor of «Правила и схемы» on a desktop, in the detail panel beside the one column (owner, 28.11: no static
 * second column): `?rule=<id>` loads a rule, `?rule=new` starts a blank one; «×» or Esc closes it. «Когда», «Тогда»,
 * the sentence and «Сохранить» top to bottom.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const picked = computed(() => (typeof route.query.rule === 'string' ? route.query.rule : null))
/** A new rule starts on the account the «Счёт: …» filter shows (Q113). */
const account = () => (typeof route.query.account === 'string' ? route.query.account : null)
const editor = useRuleEditor(() => (picked.value === 'new' ? null : picked.value), account)
const words = useRuleWords(editor.rule)
const pick = (id: string | undefined) => void router.replace({ query: { ...route.query, rule: id } })
const save = () => editor.save((saved) => pick(saved.id))
/** The cards sit flat inside the panel's own card, without their bottom inset: the panel's gap alone parts «Когда» and «Тогда» (Q87). */
const FLAT = 'border-0 bg-transparent py-0 shadow-none [&_fieldset]:pb-0'
/** Shown once the saved rule, the wallets and the categories are read: it opens at its final size, never on defaults (Q67). */
const ready = computed(() => !editor.loading.value && words.ready.value)
/** The panel mounts once the first rule is ready and stays while another one is picked: only its content swaps (Q85). */
const opened = ref(false)
watch(ready, (now) => { if (now) opened.value = true }, { immediate: true })
const title = computed(() => (picked.value === 'new' ? t('automations.mine.newRule') : t('actions.edit')))
</script>

<template>
  <DetailPanel v-if="opened" :content-key="picked ?? undefined" :aria-label="t('automations.mine.newRule')" data-rule-panel @close="pick(undefined)">
    <div v-if="ready" class="grid gap-4 py-4">
      <h2 class="truncate px-4 pe-14 pt-1 text-lg font-semibold">{{ title }}</h2>
      <RuleLocked v-if="editor.locked.value" class="mx-4" />
      <template v-else>
        <RuleWhenCard v-model="editor.rule.value" :class="FLAT" :words="words" :disabled="editor.loading.value" />
        <RuleThenCard v-model="editor.rule.value" :class="FLAT" :words="words" :disabled="editor.loading.value" ask />
        <RuleSummary class="mx-4" :text="words.summary.value" />
      </template>
      <RuleActions
        class="px-4"
        :locked="editor.locked.value"
        :saving="editor.saving.value"
        :checking="editor.checking.value"
        @save="save"
        @check="editor.check"
        @scheme="editor.openScheme"
      />
      <!-- «Открыть схемой» under the pair: in the panel's width the three would squeeze «Сохранить» (one line, Q23). -->
      <Button v-if="!editor.locked.value" variant="ghost" class="mx-4 justify-self-start" data-rule-open-scheme @click="editor.openScheme">
        {{ t('rule.openScheme') }}
      </Button>
    </div>
  </DetailPanel>
</template>

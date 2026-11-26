<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { StoreNodeSelect } from '@/entities/store'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'

import type { RuleDraft } from '../lib/rule-graph'
import type { useRuleWords } from '../model/use-rule-words'
import RuleValueRow from './RuleValueRow.vue'

/**
 * «Тогда» (boards 485768, 484035): what the rule does, how much and where; «Ещё действие» (`extras`) opens the
 * scheme. The rules screen keeps «Спрашивать «да»» inside this card (`ask`), the rule page under it.
 */
const props = defineProps<{ words: ReturnType<typeof useRuleWords>; disabled?: boolean; extras?: boolean; ask?: boolean }>()
const rule = defineModel<RuleDraft>({ required: true })
const emit = defineEmits<{ more: [] }>()
const { t } = useI18n()
</script>

<template>
  <Card flush data-tour="rule-then">
    <fieldset class="grid p-4 pt-3" :disabled="props.disabled">
      <legend class="contents"><h2 class="pt-1 pb-1 text-base font-medium">{{ t('rule.then') }}</h2></legend>
      <div class="grid [&>*:not(:last-child)]:border-b [&>*]:border-border">
        <OptionPicker v-model="rule.action" variant="row" :label="t('rule.row.action')" :title="t('rule.then')" :options="props.words.actions.value" />
        <template v-if="rule.action === 'transfer' || rule.action === 'payment'">
          <RuleValueRow
            v-model="rule.amount"
            kind="amount"
            :label="t('rule.row.amount')"
            :shown="props.words.money(rule.amount)"
            :placeholder="t('rule.enter')"
          />
          <StoreNodeSelect
            v-if="rule.action === 'transfer'"
            v-model="rule.target"
            variant="row"
            :row-label="t('rule.row.target')"
            :nodes="props.words.stores.value"
            :placeholder="t('rule.pickStore')"
          />
          <OptionPicker
            v-else
            v-model="rule.spend"
            variant="row"
            :label="t('rule.row.spend')"
            :title="t('rule.row.spend')"
            :options="props.words.categoryChoices.value.slice(1)"
            :placeholder="t('rule.pick')"
          />
        </template>
        <RuleValueRow v-else v-model="rule.text" kind="text" :label="t('rule.row.text')" :shown="rule.text" :placeholder="t('rule.enter')" />
      </div>
      <Button
        v-if="props.extras"
        type="button"
        variant="ghost"
        class="mt-2 w-fit rounded-full border border-dashed border-border px-4 text-body! font-normal"
        @click="emit('more')"
        >
        <Plus class="size-5" />
        {{ t('rule.moreAction') }}
      </Button>
      <SwitchRow v-if="props.ask" id="rule-asks-inline" v-model="rule.asks" plain class="border-t border-border py-3" :label="t('rule.asks')" label-class="text-body!" />
    </fieldset>
  </Card>
</template>

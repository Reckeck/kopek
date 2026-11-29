<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { StoreNodeSelect } from '@/entities/store'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { OptionPicker } from '@/shared/ui/option-picker'

import type { RuleDraft } from '@/shared/lib/rule-graph'
import type { useRuleWords } from '../model/use-rule-words'
import RuleValueRow from './RuleValueRow.vue'

/** «Когда» (boards 485768, 484035): the event, the wallet it watches and the condition; «Ещё условие» (`extras`, the rule page only) opens the scheme. */
const props = defineProps<{ words: ReturnType<typeof useRuleWords>; disabled?: boolean; extras?: boolean }>()
const rule = defineModel<RuleDraft>({ required: true })
const emit = defineEmits<{ more: [] }>()
const { t } = useI18n()
</script>

<template>
  <Card flush data-tour="rule-when">
    <fieldset class="grid p-4 pt-3" :disabled="props.disabled">
      <legend class="contents"><h2 class="pt-1 pb-1 text-base font-medium">{{ t('rule.when') }}</h2></legend>
      <div class="grid [&>*:not(:last-child)]:border-b [&>*]:border-border">
        <OptionPicker v-model="rule.event" variant="row" :label="t('rule.row.event')" :title="t('rule.when')" :options="props.words.events.value" />
        <StoreNodeSelect
          v-model="rule.store"
          variant="row"
          :row-label="t(rule.event === 'schedule' ? 'rule.row.from' : 'rule.row.store')"
          :nodes="props.words.stores.value"
          :placeholder="t('rule.pickStore')"
          :empty-label="rule.event === 'payment' || rule.event === 'topup' ? t('rule.anyStore') : undefined"
        />
        <OptionPicker
          v-if="rule.event === 'payment' || rule.event === 'topup'"
          v-model="rule.category"
          variant="row"
          :label="t('rule.row.if')"
          :title="t('rule.row.if')"
          :options="props.words.categoryChoices.value"
        />
        <OptionPicker
          v-else-if="rule.event === 'schedule'"
          v-model="rule.day"
          variant="row"
          :label="t('rule.row.day')"
          :title="t('rule.row.day')"
          :options="props.words.days.value"
        />
        <RuleValueRow
          v-else
          v-model="rule.threshold"
          kind="amount"
          :label="t('rule.row.below')"
          :shown="props.words.money(rule.threshold)"
          :placeholder="t('rule.enter')"
        />
      </div>
      <Button
        v-if="props.extras"
        type="button"
        variant="ghost"
        class="mt-2 w-fit rounded-full border border-dashed border-border px-4 text-body! font-normal"
        @click="emit('more')"
        >
        <Plus class="size-5" />
        {{ t('rule.moreCondition') }}
      </Button>
    </fieldset>
  </Card>
</template>

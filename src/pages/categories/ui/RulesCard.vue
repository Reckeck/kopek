<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { ActionMenu } from '@/shared/ui/action-menu'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { useRuleActions } from '../model/use-rule-actions'
import CardHead from './CardHead.vue'
import RuleRow from './RuleRow.vue'

/**
 * «Правила» (boards 528789, 994844): the head with «Добавить ›» and the rules in the order they run. On the categories
 * tab it shows the first `limit` with `›`; on the rules tab all of them, each with «⋯»: change, up, down, off, delete.
 */
const props = defineProps<{
  rules: CategorizationRule[]
  ids: string[]
  categories: Category[] | undefined
  loading: boolean
  error: unknown
  limit?: number
}>()
const emit = defineEmits<{ add: []; open: [rule: CategorizationRule]; retry: [] }>()
const { t } = useI18n()
const { actions } = useRuleActions(() => props.ids, (rule) => emit('open', rule))

const shown = computed(() => (props.limit ? props.rules.slice(0, props.limit) : props.rules))
</script>

<template>
  <Card flush data-rules-card>
    <CardHead :title="t('categoriesScreen.tab.rules')" data-rule-add @add="emit('add')" />
    <SectionState
      :loading="props.loading"
      :error="props.error"
      :empty="props.rules.length === 0"
      :empty-title="t('categoriesScreen.rule.empty')"
      :empty-description="t('categoriesScreen.rule.emptyHint')"
      skeleton="list"
      :rows="2"
      compact
      @retry="emit('retry')"
    >
      <div class="grid">
        <RuleRow
          v-for="rule in shown"
          :key="rule.id"
          :rule="rule"
          :categories="props.categories"
          :chevron="Boolean(props.limit)"
          @open="emit('open', rule)"
        >
          <template v-if="!props.limit" #trailing>
            <ActionMenu :actions="actions(rule)" :label="t('categoriesScreen.rule.menu')" :sheet="{ title: `«${rule.pattern}»` }" />
          </template>
        </RuleRow>
      </div>
    </SectionState>
  </Card>
</template>

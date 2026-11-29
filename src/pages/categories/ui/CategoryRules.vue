<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { useRuleMutations } from '@/features/categorization-rule-edit'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { Switch } from '@/shared/ui/switch'

import { useRuleActions } from '../model/use-rule-actions'

/**
 * «Правила» of a category's panel (Q47): the rules that lead to it, each with its place in the global run order («2 из
 * 14», «Выше / Ниже» move it one place — the first match wins across all categories), an on/off switch and «⋯» (change,
 * delete); a row opens the rule's editor, «Добавить правило» a new one for this category.
 */
const props = defineProps<{ rules: CategorizationRule[]; ids: string[] }>()
const emit = defineEmits<{ edit: [rule: CategorizationRule | null] }>()
const { t } = useI18n()
const { update } = useRuleMutations()
const { actions } = useRuleActions(() => props.ids, (rule) => emit('edit', rule))

const rows = computed(() =>
  props.rules.map((rule) => {
    const all = actions(rule)
    return {
      rule,
      place: props.ids.indexOf(rule.id) + 1,
      moves: all.filter((action) => action.id === 'up' || action.id === 'down'),
      menu: all.filter((action) => action.id === 'edit' || action.id === 'delete'),
    }
  }),
)
function toggle(rule: CategorizationRule, active: boolean) {
  update.mutate({ before: rule, draft: { pattern: rule.pattern, category: rule.category, active } })
}
</script>

<template>
  <section class="grid gap-1" data-category-rules data-tour="categories-rules">
    <h3 class="text-xs font-medium text-muted-foreground">{{ t('categoriesScreen.tab.rules') }}</h3>
    <p v-if="!rows.length" class="py-1 text-sm text-muted-foreground">{{ t('categoriesScreen.details.noRules') }}</p>
    <template v-else>
      <p class="pb-1 text-xs text-muted-foreground">{{ t('categoriesScreen.details.rulesOrder') }}</p>
      <div v-for="row in rows" :key="row.rule.id" class="flex min-h-11 items-center gap-0.5 border-b border-border" :data-category-rule="row.rule.id">
        <Button variant="ghost" size="block" class="min-h-11 min-w-0 flex-1 gap-2 rounded-none px-0 text-sm" data-rule-edit @click="emit('edit', row.rule)">
          <span class="grid min-w-0 text-left">
            <span class="truncate" :class="!row.rule.active && 'text-muted-foreground'">«{{ row.rule.pattern }}»</span>
            <span class="truncate text-xs tabular-nums text-muted-foreground" data-rule-place>
              {{ t('categoriesScreen.rule.placeValue', { place: row.place, count: props.ids.length }) }}
              <template v-if="!row.rule.active"> · {{ t('categoriesScreen.rule.off') }}</template>
            </span>
          </span>
        </Button>
        <Button
          v-for="action in row.moves"
          :key="action.id"
          variant="ghost"
          size="icon"
          :aria-label="action.label"
          :title="action.label"
          :disabled="Boolean(action.disabled)"
          :data-rule-action="action.id"
          @click="action.run?.()"
        >
          <component :is="action.icon" class="size-4" />
        </Button>
        <Switch
          :model-value="row.rule.active"
          :aria-label="t(row.rule.active ? 'categoriesScreen.rule.turnOff' : 'categoriesScreen.rule.turnOn')"
          data-rule-active
          @update:model-value="(value) => toggle(row.rule, Boolean(value))"
        />
        <ActionMenu :actions="row.menu" :label="t('categoriesScreen.rule.menu')" :sheet="{ title: `«${row.rule.pattern}»` }" />
      </div>
    </template>
    <Button variant="outline" class="mt-1 justify-self-start gap-1.5" data-category-rule-add @click="emit('edit', null)">
      <Plus class="size-4" />{{ t('categoriesScreen.details.addRule') }}
    </Button>
  </section>
</template>

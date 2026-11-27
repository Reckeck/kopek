<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Tag } from 'lucide-vue-next'

import { categoryKeyLabelOrDeleted } from '@/shared/lib/categories'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { useRuleActions } from '../model/use-rule-actions'

/**
 * One rule beside the rules table (owner, 27.11): «текст» → its category (the link picks the category on the
 * categories tab), where it stands in the order, on or off, and the same actions as its «⋯» as buttons.
 */
const props = defineProps<{ rule: CategorizationRule; ids: string[]; categories: Category[] | undefined }>()
const emit = defineEmits<{ edit: [] }>()
const { t } = useI18n()
const { actions } = useRuleActions(() => props.ids, () => emit('edit'))

const place = computed(() => props.ids.indexOf(props.rule.id) + 1)
const category = computed(() => categoryKeyLabelOrDeleted(props.rule.category, props.categories, t))
const ROW = 'flex min-h-11 items-center justify-between gap-3 border-b border-border py-2.5 text-sm'
</script>

<template>
  <div class="grid min-w-0 content-start gap-5" data-rule-details>
    <div class="flex min-w-0 items-center gap-3 pr-12">
      <span class="grid size-12 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-6"><Tag aria-hidden="true" /></span>
      <span class="truncate text-xl font-semibold">«{{ props.rule.pattern }}»</span>
    </div>
    <p class="text-sm text-muted-foreground">{{ t('categoriesScreen.rule.lead') }}</p>
    <div class="grid">
      <RouterLink
        :to="{ query: { category: props.rule.category } }"
        :class="cn(ROW, 'hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none')"
        data-rule-category
      >
        <span class="text-muted-foreground">{{ t('categoriesScreen.rule.category') }}</span>
        <span class="flex min-w-0 items-center gap-2 font-medium">
          <span class="truncate">{{ category }}</span>
          <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
        </span>
      </RouterLink>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('categoriesScreen.column.place') }}</span>
        <span class="font-medium tabular-nums">{{ t('categoriesScreen.rule.placeValue', { place, count: props.ids.length }) }}</span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('categoriesScreen.column.state') }}</span>
        <span class="font-medium">{{ t(props.rule.active ? 'categoriesScreen.rule.on' : 'categoriesScreen.rule.off') }}</span>
      </div>
    </div>
    <div class="flex flex-wrap gap-2" data-rule-details-actions>
      <Button
        v-for="action in actions(props.rule)"
        :key="action.id"
        :variant="action.destructive ? 'ghost' : 'outline'"
        :class="cn('gap-1.5', action.destructive && 'text-destructive hover:text-destructive')"
        :disabled="Boolean(action.disabled)"
        :data-rule-action="action.id"
        @click="action.run?.()"
      >
        <component :is="action.icon" class="size-4" />{{ action.label }}
      </Button>
    </div>
  </div>
</template>

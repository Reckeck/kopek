<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Tag } from 'lucide-vue-next'

import { categoryKeyLabelOrDeleted } from '@/shared/lib/categories'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * A rule (board 994844 «Правила»): the tag icon, ««Яндекс Go» → Такси», and under it whether it is off. The row opens
 * the rule's editor and ends in `›` (`chevron`); `#trailing` holds the «⋯» of the rules tab.
 */
const props = defineProps<{ rule: CategorizationRule; categories: Category[] | undefined; chevron?: boolean }>()
const emit = defineEmits<{ open: [] }>()
defineSlots<{ trailing?(): unknown }>()
const { t } = useI18n()
/** The whole row takes the hover and press fill, «⋯» included (owner, 27.11). */
const ROW_FILL =
  'transition-colors hover:bg-[color-mix(in_oklab,transparent,var(--foreground)_8%)] has-[[data-row-main]:active]:bg-[color-mix(in_oklab,transparent,var(--foreground)_14%)]'
const title = computed(() => `«${props.rule.pattern}» → ${categoryKeyLabelOrDeleted(props.rule.category, props.categories, t)}`)
</script>

<template>
  <div :class="cn(ROW_FILL, 'flex items-center gap-1 border-b border-border last:border-b-0', !props.chevron && 'pr-2')" data-rule-row>
    <Button
      variant="ghost"
      size="block"
      class="min-h-15 min-w-0 flex-1 gap-3 rounded-none px-4 py-2.5 hover:bg-transparent active:bg-transparent"
      data-row-main
      @click="emit('open')"
    >
      <IconBadge :icon="Tag" size="md" />
      <span class="grid min-w-0 flex-1">
        <span :class="cn('truncate text-base font-medium', !props.rule.active && 'text-muted-foreground')">{{ title }}</span>
        <span v-if="!props.rule.active" class="truncate text-sm text-muted-foreground">{{ t('categoriesScreen.rule.off') }}</span>
      </span>
      <ChevronRight v-if="props.chevron" class="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Button>
    <slot name="trailing" />
  </div>
</template>

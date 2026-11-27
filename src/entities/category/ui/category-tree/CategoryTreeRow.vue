<script setup lang="ts">
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronUp } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { matchParts } from '../../lib/match-parts'
import type { CategoryTreeLook } from './category-tree.types'

/**
 * One category row (board 528789 «Tree row», 528926 «List row»): the icon in a circle, the name, the subtitle; a round
 * ⌃/⌄ when it has subcategories, then the caller's actions (`#actions`). A subcategory (`depth` 1) is the smaller row
 * of the board's indented level. The row itself is one button (`open`).
 */
const props = withDefaults(
  defineProps<{
    label: string
    subtitle: string
    icon: Component
    look?: CategoryTreeLook
    depth?: number
    expandable?: boolean
    expanded?: boolean
    muted?: boolean
    /** The search text: what it matched in the name is marked. */
    highlight?: string
  }>(),
  { look: 'tree', depth: 0 },
)
const emit = defineEmits<{ open: []; toggle: [] }>()
defineSlots<{ actions?(): unknown }>()
const { t } = useI18n()

const nested = props.depth > 0
const BADGE = nested ? 'size-7 [&_svg]:size-3.5' : props.look === 'list' ? 'size-10 [&_svg]:size-5' : 'size-9 [&_svg]:size-5'
const TITLE = nested ? 'text-sm' : 'text-base'
const SUBTITLE = props.look === 'list' && !nested ? 'text-sm' : 'text-xs'
/** The whole row takes the hover and press fill (owner, 27.11: no fill that stops short of the row's end). */
const ROW_FILL =
  'transition-colors hover:bg-[color-mix(in_oklab,transparent,var(--foreground)_8%)] has-[[data-row-main]:active]:bg-[color-mix(in_oklab,transparent,var(--foreground)_14%)]'
</script>

<template>
  <div
    :class="cn(ROW_FILL, 'flex items-center gap-1', props.look === 'list' ? 'border-b border-border pr-2 last:border-b-0' : 'rounded-md')"
    :data-category-row="props.depth"
  >
    <Button
      variant="ghost"
      size="block"
      :class="
        cn(
          'min-w-0 flex-1 gap-3 hover:bg-transparent active:bg-transparent',
          props.look === 'list' ? 'min-h-16 rounded-none px-4 py-2.5' : nested ? 'min-h-11 px-2 py-1.5' : 'min-h-15 px-2 py-2.5',
        )
      "
      data-row-main
      @click="emit('open')"
    >
      <span :class="cn('grid shrink-0 place-items-center rounded-full bg-muted text-foreground', BADGE, nested && 'text-muted-foreground')">
        <component :is="props.icon" aria-hidden="true" />
      </span>
      <span class="grid min-w-0 flex-1">
        <span :class="cn('truncate font-medium', TITLE, props.muted && 'text-muted-foreground')" data-category-name>
          <template v-for="(part, index) in matchParts(props.label, props.highlight ?? '')" :key="index">
            <mark v-if="part.hit" class="rounded-xs bg-primary/25 font-semibold text-inherit" data-category-hit>{{ part.text }}</mark>
            <template v-else>{{ part.text }}</template>
          </template>
        </span>
        <span v-if="props.subtitle" :class="cn('truncate text-muted-foreground', SUBTITLE)" data-category-subtitle>{{ props.subtitle }}</span>
      </span>
    </Button>
    <Button
      v-if="props.expandable"
      variant="ghost"
      size="icon-sm"
      class="shrink-0 rounded-full bg-muted"
      :aria-expanded="props.expanded"
      :aria-label="props.expanded ? t('categoryTree.collapse') : t('categoryTree.expand')"
      data-category-toggle
      @click="emit('toggle')"
    >
      <component :is="props.expanded ? ChevronUp : ChevronDown" class="size-4" />
    </Button>
    <slot name="actions" />
  </div>
</template>

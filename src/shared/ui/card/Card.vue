<script setup lang="ts">
import { computed, useAttrs } from 'vue'

import { cn } from '@/shared/lib/utils'

import { CARD_PADDING } from './card.constants'
import type { CardProps } from './card.types'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<CardProps>(), { size: 'md' })
const pad = computed(() => (props.flush ? { section: '', header: '' } : CARD_PADDING[props.size]))
const attrs = useAttrs()
const cls = computed(() => (attrs as Record<string, unknown>).class as string | undefined)
const rest = computed(() => {
  const { class: _cls, ...others } = attrs as Record<string, unknown>
  return others
})
</script>

<template>
  <!-- A card of one section lays its content out itself: the frame is the section, so a `grid gap-3` or `divide-y`
       given to the card reaches its children (they used to sit glued in a wrapper the classes never touched). -->
  <div
    v-if="!$slots.header && !$slots.footer"
    data-slot="card"
    :class="cn('rounded-lg border border-border bg-card text-card-foreground', pad.section, cls)"
    v-bind="rest"
  >
    <slot />
  </div>
  <div v-else data-slot="card" :class="cn('rounded-lg border border-border bg-card text-card-foreground', cls)" v-bind="rest">
    <div v-if="$slots.header" data-slot="card-header" data-card-header :class="cn('flex flex-col gap-1', pad.section, pad.header)">
      <slot name="header" />
    </div>
    <!-- Only the section right under another one drops its top padding;
         a card without a header used to have its content glued to the edge. -->
    <div v-if="$slots.default" data-slot="card-content" :class="cn(pad.section, $slots.header && !props.flush && 'pt-0 sm:pt-0')">
      <slot />
    </div>
    <div
      v-if="$slots.footer"
      data-slot="card-footer"
      :class="cn('flex items-center gap-2', pad.section, !props.flush && ($slots.header || $slots.default) && 'pt-0 sm:pt-0')"
    >
      <slot name="footer" />
    </div>
  </div>
</template>

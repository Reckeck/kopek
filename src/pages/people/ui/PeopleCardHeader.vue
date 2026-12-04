<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Button } from '@/shared/ui/button'
import { CARD_HEAD_LINK } from '@/shared/ui/card'

/**
 * A People card's head (board 847604: padding 16 at the top, title 16 Medium, action 14 with a chevron 16). The action
 * goes to `to`, or without one is a button (`action`, «Новое ›» opens the new event's sheet, board 850259).
 */
defineProps<{ title: string; subtitle?: string; link?: string; to?: RouteLocationRaw; allLink?: string; allTo?: RouteLocationRaw }>()
const emit = defineEmits<{ action: [] }>()
defineSlots<{ subtitle?(): unknown }>()
</script>

<template>
  <div class="flex items-start justify-between gap-3 px-4 pt-4 pb-2">
    <div class="min-w-0">
      <h3 class="text-base font-medium">{{ title }}</h3>
      <p v-if="subtitle || $slots.subtitle" class="truncate text-xs text-muted-foreground">
        <slot name="subtitle">{{ subtitle }}</slot>
      </p>
    </div>
    <div class="flex shrink-0 items-center gap-3">
    <RouterLink
      v-if="allTo && allLink"
      :to="allTo"
      :class="[CARD_HEAD_LINK, '-my-2.5 py-2.5']"
      data-people-all
    >
      {{ allLink }}
      <ChevronRight class="size-4" />
    </RouterLink>
    <RouterLink
      v-if="to && link"
      :to="to"
      :class="[CARD_HEAD_LINK, '-my-2.5 py-2.5']"
    >
      {{ link }}
      <ChevronRight class="size-4" />
    </RouterLink>
    <Button
      v-else-if="link"
      variant="bare"
      class="-my-2.5 -mr-2 h-auto shrink-0 gap-0.5 px-2 py-2.5 text-sm font-normal text-muted-foreground hover:text-foreground"
      @click="emit('action')"
    >
      {{ link }}
      <ChevronRight class="size-4" />
    </Button>
    </div>
  </div>
</template>

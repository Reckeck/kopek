<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Button } from '@/shared/ui/button'

/**
 * A card's head on the account page (board 386151, Card header): the title and «Все ›» / «Изменить ›» (or the `link`
 * slot). With `to` the link opens a page; without it a `link` is a button that emits `link` («Субсчета · Новый ›»).
 */
const props = defineProps<{ title: string; link?: string; to?: RouteLocationRaw }>()
const emit = defineEmits<{ link: [] }>()
</script>

<template>
  <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
    <h3 class="truncate text-base font-medium">{{ props.title }}</h3>
    <RouterLink
      v-if="props.to"
      :to="props.to"
      class="inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground
        hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <slot name="link">{{ props.link }}</slot>
      <ChevronRight class="size-4" />
    </RouterLink>
    <Button
      v-else-if="props.link"
      type="button"
      variant="ghost"
      class="-my-2.5 h-10 shrink-0 gap-0.5 px-0 text-sm font-medium text-muted-foreground hover:bg-transparent hover:text-foreground"
      @click="emit('link')"
    >
      {{ props.link }}
      <ChevronRight class="size-4" />
    </Button>
  </div>
</template>

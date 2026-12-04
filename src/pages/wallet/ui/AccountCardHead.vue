<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Button } from '@/shared/ui/button'
import { CARD_HEAD_LINK } from '@/shared/ui/card'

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
      :class="[CARD_HEAD_LINK, 'font-medium']"
    >
      <slot name="link">{{ props.link }}</slot>
      <ChevronRight class="size-4" />
    </RouterLink>
    <Button
      v-else-if="props.link"
      type="button"
      variant="ghost"
      class="-my-2.5 -mr-2 h-10 shrink-0 gap-0.5 px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      @click="emit('link')"
    >
      {{ props.link }}
      <ChevronRight class="size-4" />
    </Button>
  </div>
</template>

<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Button } from '@/shared/ui/button'

/**
 * A Budget card's head (boards 439638, 439865): the title and the way on («Лимиты ›», «Добавить ›»):
 * a link with `to`, else a button that emits `action`. Attributes (`data-*`) go to that link or button.
 * On touch the link and the button (the `link` variant, no minimum height) grow to 40 px with a negative margin of the
 * same size, so the head keeps the board's 24 px.
 */
defineOptions({ inheritAttrs: false })
/** `titleTo`: the title names a screen of its own («Регулярные» → the regular payments) and leads there (LINKS-AUDIT §5). */
defineProps<{ title: string; link?: string; to?: RouteLocationRaw; titleTo?: RouteLocationRaw }>()
const emit = defineEmits<{ action: [] }>()

const LINK = `inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm text-muted-foreground hover:text-foreground
  pointer-coarse:-my-2.5 pointer-coarse:py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`
</script>

<template>
  <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
    <h3 class="min-w-0 truncate text-base font-medium">
      <RouterLink
        v-if="titleTo"
        :to="titleTo"
        class="rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-budget-card-title
        >{{ title }}</RouterLink
      >
      <template v-else>{{ title }}</template>
    </h3>
    <RouterLink v-if="to" :to="to" :class="LINK" v-bind="$attrs">{{ link }}<ChevronRight class="size-4" /></RouterLink>
    <Button
      v-else-if="link"
      variant="link"
      size="sm"
      class="h-auto gap-0.5 px-0 text-sm font-normal text-muted-foreground hover:text-foreground hover:no-underline pointer-coarse:-my-2.5
        pointer-coarse:py-2.5"
      v-bind="$attrs"
      @click="emit('action')"
    >
      {{ link }}<ChevronRight class="size-4" />
    </Button>
  </div>
</template>

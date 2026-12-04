<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { CARD_HEAD_LINK } from '@/shared/ui/card'

/**
 * The head of a card of page 11 (boards 481915, 482279): the title and the way on («Добавить ›», «История ›»).
 * On touch the link grows to 40 px with a negative margin of the same size, so the head keeps the board's height.
 */
defineOptions({ inheritAttrs: false })
defineProps<{ title: string; link?: string; to?: RouteLocationRaw }>()

const LINK = `${CARD_HEAD_LINK} pointer-coarse:-my-2.5 pointer-coarse:py-2.5`
</script>

<template>
  <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
    <h3 class="min-w-0 truncate text-base font-medium">{{ title }}</h3>
    <RouterLink v-if="to && link" :to="to" :class="LINK" v-bind="$attrs">{{ link }}<ChevronRight class="size-4" /></RouterLink>
  </div>
</template>

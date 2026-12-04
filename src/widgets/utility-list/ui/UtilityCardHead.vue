<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { CARD_HEAD_LINK } from '@/shared/ui/card'

/**
 * The head of a utilities card (board 482279): the title and its way on («История ›», «Статья ›»).
 * On touch the link grows to 40 px with a negative margin of the same size, so the head keeps the board's height.
 */
defineProps<{ title: string; link: string; to: RouteLocationRaw }>()

const LINK = `${CARD_HEAD_LINK} pointer-coarse:-my-2.5 pointer-coarse:py-2.5`
</script>

<template>
  <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-1">
    <h3 class="min-w-0 truncate text-base font-medium">{{ title }}</h3>
    <RouterLink :to="to" :class="LINK" data-card-action>{{ link }}<ChevronRight class="size-4" /></RouterLink>
  </div>
</template>

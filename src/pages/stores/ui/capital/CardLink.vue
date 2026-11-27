<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Button } from '@/shared/ui/button'

/** The link of a card head: «Подробнее ›», «Все ›» (14 Medium, muted, a chevron). */
const props = defineProps<{ to: RouteLocationRaw }>()
</script>

<template>
  <Button as-child variant="ghost" size="sm" class="-mr-2 shrink-0 gap-0.5 text-sm text-muted-foreground">
    <RouterLink :to="props.to" data-card-action><slot /><ChevronRight /></RouterLink>
  </Button>
</template>

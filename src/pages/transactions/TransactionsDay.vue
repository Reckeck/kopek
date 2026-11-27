<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { SpendingDay } from '@/widgets/spending-calendar'

/** One day of spending (board 409200): the calendar's day leads here; another day of its map stays here. */
const route = useRoute()
const date = computed(() => String(route.params.date ?? ''))
</script>

<template>
  <SpendingDay :date="date" />
</template>

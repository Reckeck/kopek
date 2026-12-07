<script setup lang="ts">
import { Button } from '@/shared/ui/button'

/** The year chips of a tax page (boards «Tax export — personal pack», «foreign accounts»). */
defineProps<{ years: number[] }>()
const year = defineModel<number>({ required: true })
const CHIP = 'rounded-full px-4 text-sm font-normal'
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <Button
      v-for="option in years"
      :key="option"
      :variant="year === option ? 'default' : 'outline'"
      size="sm"
      :class="[CHIP, year !== option && 'bg-card']"
      :aria-pressed="year === option"
      :data-tax-year="option"
      @click="year = option"
    >
      {{ option }}
    </Button>
  </div>
</template>

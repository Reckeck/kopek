<script setup lang="ts">
import { ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'

/**
 * A block of «Итоги» that asks for its data only when it comes near the screen: `seen` fires once, then the observer
 * stops. The block keeps its place in the grid (`class`) whether it is seen yet or not.
 */
const emit = defineEmits<{ seen: [] }>()
const root = ref<HTMLElement | null>(null)
const { stop } = useIntersectionObserver(
  root,
  (entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return
    emit('seen')
    stop()
  },
  { rootMargin: '200px' },
)
</script>

<template>
  <div ref="root" class="grid min-w-0 empty:hidden"><slot /></div>
</template>

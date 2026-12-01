<script setup lang="ts">
import { computed } from 'vue'

/**
 * The six-digit code of a transfer, big, as the receiving device shows it. `alternatives` is the place next to the
 * code for another way to hand it over (a QR code to show or scan); empty for now.
 */
const props = defineProps<{ code: string }>()
defineSlots<{ alternatives?(): unknown }>()

const spaced = computed(() => `${props.code.slice(0, 3)} ${props.code.slice(3)}`.trim())
</script>

<template>
  <div class="grid justify-items-center gap-3" data-transfer-code-card>
    <p class="py-2 text-center font-mono text-4xl font-semibold tracking-widest tabular-nums" aria-live="polite" data-transfer-code>{{ spaced }}</p>
    <div v-if="$slots.alternatives" class="flex flex-wrap justify-center gap-2" data-transfer-code-alternatives>
      <slot name="alternatives" />
    </div>
  </div>
</template>

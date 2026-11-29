<script setup lang="ts">
import { computed } from 'vue'

import { normalizeColor, storeColorById, tintStyle } from '@/shared/lib/store-tint'

/**
 * An account's colour as a small dot before its name in a line of text (Q96): an operation's `Тинькофф → Наличные`,
 * a transfer's «Откуда → Куда». The account's own colour or its parent's (`storeColorById`), or `color` when the caller
 * has it; no colour draws nothing, so a neutral account's name reads as before.
 */
const props = defineProps<{ storeId?: string | null; color?: string | null }>()
const color = computed(() => normalizeColor(props.color) || storeColorById(props.storeId))
</script>

<template>
  <span
    v-if="color"
    class="store-tint mr-1 inline-block size-2 shrink-0 rounded-full bg-current align-middle"
    :style="tintStyle(color)"
    :data-store-color="color"
    data-store-dot
    aria-hidden="true"
  />
</template>

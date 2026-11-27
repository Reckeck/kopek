<script setup lang="ts">
import type { Component } from 'vue'
import { Check } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/** One category of the picker sheet (board 532506): the icon in a 32 px circle, the name, a tick on the chosen one. */
const props = defineProps<{ label: string; icon: Component; picked: boolean }>()
const emit = defineEmits<{ pick: [] }>()
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    class="h-12 w-full justify-start gap-3 rounded-sm px-2 text-left text-sm font-medium"
    :class="props.picked && 'bg-foreground/4'"
    :aria-pressed="props.picked"
    @click="emit('pick')"
  >
    <span class="grid size-8 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-5">
      <component :is="props.icon" aria-hidden="true" />
    </span>
    <span class="min-w-0 flex-1 truncate">{{ props.label }}</span>
    <Check v-if="props.picked" class="size-4 shrink-0" aria-hidden="true" />
  </Button>
</template>

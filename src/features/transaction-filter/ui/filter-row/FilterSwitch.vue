<script setup lang="ts">
import { Switch } from '@/shared/ui/switch'

/** An on/off line of the filter (board 06 «Фильтр»): the label in 15 px, the switch on the right, no frame. */
const props = defineProps<{ id: string; label: string }>()
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <div class="flex min-h-13 items-center justify-between gap-3 py-2">
    <label :for="props.id" class="text-lead font-medium">{{ props.label }}</label>
    <Switch :id="props.id" v-model="model" />
  </div>
</template>

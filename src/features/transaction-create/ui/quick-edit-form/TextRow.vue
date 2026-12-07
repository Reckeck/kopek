<script setup lang="ts">
import { Input } from '@/shared/ui/input'

/** A line of the edit form whose value is typed in place (board 466664: «Кому», «Заметка»). */
const props = defineProps<{ id: string; label: string; placeholder?: string; maxlength?: number }>()
const model = defineModel<string>({ default: '' })
</script>

<template>
  <div class="flex min-h-11 items-center gap-3 py-1.5">
    <label :for="props.id" class="shrink-0 text-body text-muted-foreground">{{ props.label }}</label>
    <Input
      size="sm"
      :id="props.id"
      v-model="model"
      autocomplete="off"
      :maxlength="props.maxlength ?? 200"
      :placeholder="props.placeholder"
      class="min-w-0 flex-1 border-0 bg-transparent px-1 text-right text-body font-medium shadow-none placeholder:font-normal"
    />
  </div>
</template>

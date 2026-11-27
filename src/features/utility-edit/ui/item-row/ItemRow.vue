<script setup lang="ts">
/**
 * A row of the item sheet (board 482971): the label on the left, its value or control on the right, a rule under it;
 * a failed save writes its message under the row.
 */
const props = defineProps<{ label: string; for?: string; required?: boolean; error?: string }>()
</script>

<template>
  <div class="grid border-b border-border py-1.5" :data-invalid="props.error ? '' : undefined" data-item-row>
    <div class="flex min-h-9 items-center gap-3">
      <label :for="props.for" class="shrink-0 text-body text-muted-foreground">
        {{ props.label }}<span v-if="props.required" class="text-destructive" aria-hidden="true"> *</span>
      </label>
      <div class="ms-auto flex min-w-0 items-center justify-end gap-1 text-body font-medium"><slot /></div>
    </div>
    <p v-if="props.error" class="pb-1 text-right text-xs text-destructive" role="alert">{{ props.error }}</p>
  </div>
</template>

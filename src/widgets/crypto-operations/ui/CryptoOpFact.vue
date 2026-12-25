<script setup lang="ts">
/** One «name — value» line of the operation's card; `#hint` is a quiet line under the value. */
const props = defineProps<{ label: string }>()
defineSlots<{ default(): unknown; hint?(): unknown }>()
</script>

<template>
  <div class="flex min-h-8 items-center justify-between gap-4 border-b border-border py-1.5 last:border-b-0 pointer-coarse:min-h-10.25 pointer-coarse:py-2.5">
    <dt class="shrink-0 text-muted-foreground">{{ props.label }}</dt>
    <dd class="min-w-0 text-right font-medium [overflow-wrap:anywhere]">
      <slot />
      <span v-if="$slots.hint" class="block text-xs font-normal text-muted-foreground"><slot name="hint" /></span>
    </dd>
  </div>
</template>

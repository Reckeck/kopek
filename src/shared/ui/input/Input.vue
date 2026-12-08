<script setup lang="ts">
import { computed, useAttrs } from 'vue'

import { cn } from '@/shared/lib/utils'
import { FIELD_SIZE, FIELD_SURFACE, type FieldSize } from '@/shared/ui/control-size'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{ size?: FieldSize }>(), { size: 'default' })

const model = defineModel<string | number>({ default: '' })

const attrs = useAttrs()
const cls = computed(() => (attrs as Record<string, unknown>).class as string | undefined)
const rest = computed(() => {
  const { class: _cls, ...others } = attrs as Record<string, unknown>
  return others
})

function onInput(event: Event) {
  model.value = (event.target as HTMLInputElement).value
}
</script>

<template>
  <input
    :value="model"
    :class="cn(
      FIELD_SURFACE,
      FIELD_SIZE[props.size],
      'flex w-full placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-foreground/55 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50',
      cls,
    )"
    v-bind="rest"
    @input="onInput"
  >
</template>
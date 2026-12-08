<script setup lang="ts">
import { computed, useAttrs } from 'vue'

import { cn } from '@/shared/lib/utils'
import { FIELD_PADDING, FIELD_SURFACE, textareaRows } from '@/shared/ui/control-size'

/** As tall as its rows (3 by default, 2–6): the same padding and text as an input, no resize handle, no auto-grow. */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ rows?: number | string }>()
const rows = computed(() => textareaRows(props.rows === undefined ? undefined : Number(props.rows)))
const model = defineModel<string>({ default: '' })

const attrs = useAttrs()
const cls = computed(() => (attrs as Record<string, unknown>).class as string | undefined)
const rest = computed(() => {
  const { class: _cls, ...others } = attrs as Record<string, unknown>
  return others
})

function onInput(event: Event) {
  model.value = (event.target as HTMLTextAreaElement).value
}
</script>

<template>
  <textarea
    :value="model"
    :rows="rows"
    :class="cn(
      FIELD_SURFACE,
      FIELD_PADDING,
      'block w-full resize-none py-2 leading-5 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-foreground/55 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50',
      cls,
    )"
    v-bind="rest"
    @input="onInput"
  />
</template>

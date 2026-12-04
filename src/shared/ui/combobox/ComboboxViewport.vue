<script setup lang="ts">
import type { ComboboxViewportProps } from "reka-ui"
import type { HTMLAttributes } from "vue"
import { reactiveOmit } from "@vueuse/core"
import { ComboboxViewport, useForwardProps } from "reka-ui"
import { cn } from '@/shared/lib/utils'
import { Scroller } from '@/shared/ui/scroller'

const props = defineProps<ComboboxViewportProps & { class?: HTMLAttributes["class"] }>()

const delegatedProps = reactiveOmit(props, "class")

const forwarded = useForwardProps(delegatedProps)
</script>

<template>
  <ComboboxViewport as-child data-slot="combobox-viewport" v-bind="forwarded">
    <Scroller :class="cn('max-h-[300px] scroll-py-1 overflow-x-hidden', props.class)">
      <slot />
    </Scroller>
  </ComboboxViewport>
</template>

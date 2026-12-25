<script setup lang="ts">
import type { VariantProps } from "class-variance-authority"
import type { ToggleGroupItemProps } from "reka-ui"
import type { HTMLAttributes } from "vue"
import { reactiveOmit } from "@vueuse/core"
import { ToggleGroupItem, useForwardProps } from "reka-ui"
import { inject } from "vue"
import { cn } from '@/shared/lib/utils'
import { toggleVariants } from '@/shared/ui/toggle'

type ToggleGroupVariants = Omit<VariantProps<typeof toggleVariants>, 'variant'> & {
  variant?: NonNullable<VariantProps<typeof toggleVariants>['variant']> | 'range'
  spacing?: number
}

const props = defineProps<ToggleGroupItemProps & {
  class?: HTMLAttributes["class"]
  variant?: ToggleGroupVariants["variant"]
  size?: ToggleGroupVariants["size"]
}>()

const context = inject<ToggleGroupVariants>("toggleGroup")

/** The range switch looks like `segmented` plus the pill classes below. */
const base = (value: ToggleGroupVariants['variant']) => (value === 'range' ? 'segmented' : value)

const delegatedProps = reactiveOmit(props, "class", "size", "variant")
const forwardedProps = useForwardProps(delegatedProps)
</script>

<template>
  <ToggleGroupItem
    v-slot="slotProps"
    data-slot="toggle-group-item"
    :data-variant="context?.variant || variant"
    :data-size="context?.size || size"
    :data-spacing="context?.spacing"
    v-bind="forwardedProps"
    :class="cn(
      toggleVariants({
        variant: base(context?.variant || variant),
        size: context?.size || size,
      }),
      'data-[variant=range]:rounded-full data-[variant=range]:text-xs',
      'data-[variant=segmented]:h-full data-[variant=segmented]:min-h-0 data-[variant=segmented]:pointer-coarse:min-w-10',
      // On touch the track has no inset (a segment is the 40 px target): the picked chip is drawn 4 px inside it, as with a mouse.
      'data-[variant=segmented]:pointer-coarse:isolate data-[variant=segmented]:pointer-coarse:data-[state=on]:bg-transparent',
      'data-[variant=segmented]:pointer-coarse:data-[state=on]:before:absolute data-[variant=segmented]:pointer-coarse:data-[state=on]:before:inset-1',
      'data-[variant=segmented]:pointer-coarse:data-[state=on]:before:-z-10',
      'data-[variant=segmented]:pointer-coarse:data-[state=on]:before:rounded-md data-[variant=segmented]:pointer-coarse:data-[state=on]:before:bg-background',
      'w-auto min-w-0 shrink-0 px-3 focus:z-10 focus-visible:z-10',
      'data-[spacing=0]:rounded-none data-[spacing=0]:shadow-none data-[spacing=0]:first:rounded-l-md data-[spacing=0]:last:rounded-r-md data-[spacing=0]:data-[variant=outline]:border-l-0 data-[spacing=0]:data-[variant=outline]:first:border-l',
      props.class)"
  >
    <slot v-bind="slotProps" />
  </ToggleGroupItem>
</template>

<script setup lang="ts">
import { Primitive } from 'reka-ui'

import { cn } from '@/shared/lib/utils'

import type { InteractiveProps } from './interactive.types'
import { interactiveVariants } from './interactive.variants'

/**
 * Gives an element the shared hover and keyboard-focus look (`interactiveVariants`). Wrap a link or a button with
 * `as-child`: `<Interactive as-child kind="row"><RouterLink :to>…</RouterLink></Interactive>`; it adds no element.
 */
const props = withDefaults(defineProps<InteractiveProps>(), { kind: 'row', underline: false, bleed: false, as: 'div' })
</script>

<template>
  <Primitive :as="props.as" :as-child="props.asChild" :class="cn(interactiveVariants({ kind: props.kind, underline: props.underline, bleed: props.bleed }), props.class)">
    <slot />
  </Primitive>
</template>

<script setup lang="ts">
import type { Component, HTMLAttributes } from 'vue'

import { cn } from '@/shared/lib/utils'

import { PAGE_BODY_CLASS, PAGE_INSET_CLASS } from './page-container.constants'
import type { PageInset } from './page-container.types'

/**
 * The one box every page lines up in: the top bar, the sandbox bar and the page itself take their sides and maximum
 * width from here, so their edges meet. The sides are `--page-gutter` / `--page-gutter-start` (styles.css), changed in
 * one place for all pages. `class` goes on the outer box (a scroller, a header), `body-class` on the inner one.
 */
const props = withDefaults(
  defineProps<{ inset?: PageInset; as?: string | Component; class?: HTMLAttributes['class']; bodyClass?: HTMLAttributes['class'] }>(),
  { inset: 'page', as: 'div', class: undefined, bodyClass: undefined },
)
</script>

<template>
  <component :is="props.as" :class="cn(PAGE_INSET_CLASS[props.inset], props.class)" data-page-container>
    <div :class="cn(PAGE_BODY_CLASS[props.inset], props.bodyClass)">
      <slot />
    </div>
  </component>
</template>

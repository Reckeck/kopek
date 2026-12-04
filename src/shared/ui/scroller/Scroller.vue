<script setup lang="ts">
import { type Component, computed, useTemplateRef } from 'vue'
import { type MaybeElement, unrefElement } from '@vueuse/core'

import { useScrollEdges } from '@/shared/lib/use-scroll-edges'

import type { ScrollerOrientation } from './scroller.types'

/**
 * The one scrolling box. Content that continues past an edge fades out there (a CSS mask, no layout change: see
 * `[data-scroller]` in styles.css); an edge with nothing beyond it stays sharp. `class` and attributes go on the
 * scrolling element itself, `el` is that element (scrollIntoView, back-stack, virtual lists).
 */
const props = withDefaults(defineProps<{ orientation?: ScrollerOrientation; fade?: boolean; as?: string | Component }>(), {
  orientation: 'vertical',
  fade: true,
  as: 'div',
})

const root = useTemplateRef<MaybeElement>('root')
const element = computed(() => unrefElement(root) as HTMLElement | null)
const edges = useScrollEdges(element)
const vertical = computed(() => props.orientation !== 'horizontal')
const horizontal = computed(() => props.orientation !== 'vertical')

defineExpose({ el: element })
</script>

<template>
  <component
    :is="props.as"
    ref="root"
    data-scroller
    :data-orientation="props.orientation"
    :data-fade="props.fade || undefined"
    :data-fade-top="(props.fade && vertical && edges.top) || undefined"
    :data-fade-bottom="(props.fade && vertical && edges.bottom) || undefined"
    :data-fade-left="(props.fade && horizontal && edges.left) || undefined"
    :data-fade-right="(props.fade && horizontal && edges.right) || undefined"
  >
    <slot />
  </component>
</template>

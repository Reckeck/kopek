<script setup lang="ts">
import type { Component } from 'vue'

/** What a `ChoiceCard` shows, the same in a radio item and in a lone button: icon, title (with the radio dot in the `option` variant), line. */
defineProps<{ icon?: Component; title: string; text?: string; hintId: string; option: boolean }>()
defineSlots<{ icon?(): unknown; title?(): unknown }>()
</script>

<template>
  <slot name="icon"><component :is="icon" v-if="icon" class="size-8 text-primary" aria-hidden="true" /></slot>
  <span v-if="option" class="flex items-center justify-between gap-3">
    <span class="text-sm font-medium"><slot name="title">{{ title }}</slot></span>
    <span
      class="grid size-5 shrink-0 place-items-center rounded-full border border-strong group-data-[state=checked]:border-primary group-aria-pressed:border-primary"
      aria-hidden="true"
      data-choice-marker
    >
      <span class="size-2.5 rounded-full bg-primary opacity-0 group-data-[state=checked]:opacity-100 group-aria-pressed:opacity-100" />
    </span>
  </span>
  <span v-else class="text-base font-medium"><slot name="title">{{ title }}</slot></span>
  <span v-if="text" :id="hintId" class="text-sm text-muted-foreground">{{ text }}</span>
</template>

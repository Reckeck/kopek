<script setup lang="ts">
import { PropertyInfo } from '@/shared/ui/property-info'

import type { InfoRowProps } from './info-row.types'

/**
 * A row of a form card whose name has an ⓘ (owner Q95): the name with its ⓘ on the left, outside the control, and the
 * row's own control — an `OptionPicker` row or a `DateTimePicker` row with an empty name — filling the rest.
 */
const props = withDefaults(defineProps<InfoRowProps>(), { for: undefined, info: undefined })
</script>

<template>
  <div class="flex min-h-13 min-w-0 items-center gap-3 border-b border-border" data-info-row>
    <PropertyInfo :label="props.label" :info="props.info" :for="props.for" label-class="shrink-0 text-body font-normal text-muted-foreground" />
    <div class="min-w-0 flex-1">
      <slot />
    </div>
  </div>
</template>

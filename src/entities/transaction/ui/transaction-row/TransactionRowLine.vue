<script setup lang="ts">
import { EntityLink } from '@/shared/ui/entity-link'
import { StoreDot } from '@/shared/ui/store-dot'

import type { RowLinePart } from '../../lib/row-line'

/**
 * The row's second line (`Тинькофф · Пятёрочка`): with `linked` the account and the contact it names lead to them, above
 * the row's see-through open button (LINKS-AUDIT §4); the rest is text. The default slot follows the text (an exchange's
 * given sum). An account wears its colour as a dot before its name (Q96).
 */
const props = defineProps<{ parts: RowLinePart[]; linked: boolean; phone: boolean }>()
defineSlots<{ default?(): unknown }>()
</script>

<template>
  <p class="pointer-events-none relative truncate text-muted-foreground" :class="props.phone ? 'text-sm' : 'text-xs'" data-tx-line>
    <template v-for="(part, index) in props.parts" :key="index">
      <template v-if="index">{{ ' · ' }}</template>
      <template v-for="(piece, at) in part" :key="at">
        <StoreDot v-if="piece.target?.kind === 'store'" :store-id="piece.target.id" />
        <EntityLink
          v-if="props.linked && piece.target"
          :target="piece.target"
          :label="piece.text"
          plain
          :menu="false"
          class="pointer-events-auto relative inline text-current"
        />
        <template v-else>{{ piece.text }}</template>
      </template>
    </template>
    <slot />
  </p>
</template>

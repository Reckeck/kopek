<script setup lang="ts">
import { computed } from 'vue'

import { useCryptoPurchaseActions } from '@/features/crypto-purchase-edit'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'

/** What can be done with the operation's purchase: the same list its row's menu has. */
const props = defineProps<{ row: CryptoOpRow }>()
const actionsOf = useCryptoPurchaseActions()
const actions = computed(() => actionsOf(props.row))
</script>

<template>
  <ButtonRow v-if="actions.length" data-tour="crypto-op-attach" data-crypto-op-actions>
    <Button
      v-for="action in actions"
      :key="action.id"
      :variant="action.destructive ? 'destructive' : 'outline'"
      class="rounded-xl px-3"
      :class="!action.destructive && 'border-border-strong bg-card'"
      :data-crypto-op-action="action.id"
      @click="action.run?.()"
    >
      <component :is="action.icon" />{{ action.label }}
    </Button>
  </ButtonRow>
</template>

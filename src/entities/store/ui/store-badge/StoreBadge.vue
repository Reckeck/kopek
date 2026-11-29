<script setup lang="ts">
import { computed } from 'vue'

import { storeIcon } from '@/shared/lib/store-icons'
import { storeColor } from '@/shared/lib/store-tint'
import { IconBadge, type IconBadgeSize } from '@/shared/ui/icon-badge'

/**
 * An account's round icon (Q96), the one every list, picker and card shows: the glyph of its kind in the account's
 * colour on a soft wash of it — a sub-account without a colour wears its parent's; none reads neutral.
 */
const props = withDefaults(defineProps<{ store: Pick<Store, 'id' | 'color' | 'parent_id' | 'kind' | 'sub_type' | 'property'>; size?: IconBadgeSize }>(), {
  size: 'md',
})
const color = computed(() => storeColor(props.store))
</script>

<template>
  <IconBadge :icon="storeIcon(props.store)" :size="props.size" :color="color" data-store-badge />
</template>

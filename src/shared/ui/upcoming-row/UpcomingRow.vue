<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { cn } from '@/shared/lib/utils'
import { upcomingEntity } from '@/shared/lib/upcoming-entity'
import { upcomingLocation } from '@/shared/lib/upcoming-link'
import { useEntityMenu } from '@/shared/ui/entity-link'
import { interactiveVariants } from '@/shared/ui/interactive'
import { RowMenu, useOpenAction } from '@/shared/ui/row-menu'

/**
 * The frame of a row in an upcoming list: it opens what planned the item (`upcomingLink`) and its right click (a long
 * press on touch) lists the actions of that card; an item with nowhere to lead stays a plain row. The row's look is the slot.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ item: UpcomingItem; subtitle?: string }>()
const route = useRoute()
const router = useRouter()
const menuOf = useEntityMenu()
const openAction = useOpenAction()

const to = computed(() => upcomingLocation(props.item, route.query))
const entity = computed(() => upcomingEntity(props.item))
const goTo = () => to.value && void router.push(to.value)
const actions = () => (entity.value ? menuOf(entity.value, props.item.title, { open: to.value ? goTo : undefined }) : to.value ? [openAction(goTo)] : [])
</script>

<template>
  <RowMenu :actions="actions" :disabled="!to" :sheet="{ title: item.title, description: subtitle }">
    <RouterLink
      v-if="to"
      v-bind="$attrs"
      :to="to"
      :class="cn('block', interactiveVariants({ kind: 'row' }))"
      data-upcoming-link
    >
      <slot />
    </RouterLink>
    <div v-else v-bind="$attrs"><slot /></div>
  </RowMenu>
</template>

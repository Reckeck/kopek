<script setup lang="ts">
import { Building2, Check, Repeat } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { InitialsAvatar } from '@/shared/ui/initials-avatar'

/**
 * One contact of the picker (the rows of `CategorySelect` / `StoreNodeSelect`: 48 px, a 32 px round mark): the initial
 * for a person, a building for a company or ИП, the exchange arrows for an exchanger; a tick on the picked one.
 */
const props = defineProps<{ contact: Contact; picked: boolean }>()
const emit = defineEmits<{ pick: [] }>()
const ICONS = { company: Building2, exchanger: Repeat } as const
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    class="h-12 w-full justify-start gap-2.5 rounded-sm px-2 text-left text-sm font-medium hover:bg-hover focus-visible:bg-hover md:h-10"
    :class="props.picked && 'bg-selected'"
    :aria-pressed="props.picked"
    :data-contact-pick="props.contact.id"
    @click="emit('pick')"
  >
    <InitialsAvatar v-if="props.contact.kind === 'person'" :name="props.contact.name" size="sm" />
    <span v-else class="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-4.5">
      <component :is="ICONS[props.contact.kind]" aria-hidden="true" />
    </span>
    <span class="min-w-0 flex-1 truncate">{{ props.contact.name }}</span>
    <Check v-if="props.picked" class="size-4 shrink-0" aria-hidden="true" />
  </Button>
</template>

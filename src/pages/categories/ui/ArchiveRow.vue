<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Archive, ChevronDown, ChevronUp } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/** «Показать архив (N)» at the end of the list (Q46): the archived categories stay out of sight until it is pressed. */
const props = defineProps<{ count: number; open: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
const { t } = useI18n()
</script>

<template>
  <Button
    variant="ghost"
    size="block"
    class="min-h-11 justify-center gap-2 rounded-none text-sm text-muted-foreground"
    :aria-expanded="props.open"
    data-categories-archive
    @click="emit('toggle')"
  >
    <Archive class="size-4" />
    {{ t(props.open ? 'categoriesScreen.hideArchive' : 'categoriesScreen.showArchive', { count: props.count }) }}
    <component :is="props.open ? ChevronUp : ChevronDown" class="size-4" />
  </Button>
</template>

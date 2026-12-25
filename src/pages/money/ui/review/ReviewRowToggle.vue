<script setup lang="ts">
import { ChevronDown, ChevronRight } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'

/** The chevron of a parent row in «Итоги»: opens or hides its subcategories and nothing else (the row's own click picks). */
const props = defineProps<{ expanded: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
const { t } = useI18n()
</script>

<template>
  <Button
    variant="ghost"
    size="icon-sm"
    class="shrink-0 rounded-full"
    :aria-expanded="props.expanded"
    :aria-label="props.expanded ? t('categoryTree.collapse') : t('categoryTree.expand')"
    data-review-row-toggle
    @click.stop="emit('toggle')"
  >
    <component :is="props.expanded ? ChevronDown : ChevronRight" class="size-4" />
  </Button>
</template>

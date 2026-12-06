<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'

/** «Показать ещё 20 · показано 5 из 64» under the feed's rows: the list grows in place, the page stays. */
const props = defineProps<{ next: number; shown: number; total: number; loading?: boolean }>()
const emit = defineEmits<{ more: [] }>()
const { t } = useI18n()
</script>

<template>
  <Button
    variant="ghost"
    size="block"
    class="h-11 w-full justify-center rounded-none border-t border-border text-sm font-medium text-muted-foreground"
    :disabled="props.loading"
    data-feed-more
    @click="emit('more')"
  >
    {{ t('operationsFeed.more', { count: props.next, shown: props.shown, total: props.total }) }}
  </Button>
</template>

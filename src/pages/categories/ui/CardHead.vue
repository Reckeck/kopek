<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/**
 * A card's head (board 528789 «Header»): the title on the left, «Добавить ›» on the right. On touch the button grows
 * to 40 px with a negative margin of the same size, so the head keeps the board's 24 px.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ title: string }>()
const emit = defineEmits<{ add: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
    <h2 class="min-w-0 truncate text-base font-medium">{{ props.title }}</h2>
    <Button
      variant="link"
      size="sm"
      class="h-auto gap-0.5 px-0 text-sm font-normal text-muted-foreground hover:text-foreground hover:no-underline pointer-coarse:-my-2.5
        pointer-coarse:py-2.5"
      v-bind="$attrs"
      @click="emit('add')"
    >
      {{ t('categoriesScreen.add') }}<ChevronRight class="size-4" />
    </Button>
  </div>
</template>

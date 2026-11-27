<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { TableCell, TableRow } from '@/shared/ui/table'

/**
 * «Добавить подкатегорию» closing a parent's open level (board 523587): a dashed round «+» and the words, on the
 * indented line of the subcategories. `table`: a row of the desktop table across its columns.
 */
const props = defineProps<{ table?: boolean; columns?: number }>()
const emit = defineEmits<{ add: [] }>()
const { t } = useI18n()
</script>

<template>
  <TableRow v-if="props.table" class="border-b-0 hover:bg-transparent">
    <TableCell :colspan="props.columns" class="p-0 pl-2">
      <div class="ml-6 border-l border-border pb-1.5 pl-1">
        <Button variant="ghost" size="block" class="w-auto gap-3 px-2 py-1.5 text-sm font-normal text-muted-foreground" data-category-add-child @click="emit('add')">
          <span class="grid size-7 shrink-0 place-items-center rounded-full border border-dashed border-muted-foreground/60"><Plus class="size-3.5" /></span>
          {{ t('subcatScreen.addChild') }}
        </Button>
      </div>
    </TableCell>
  </TableRow>
  <Button v-else variant="ghost" size="block" class="min-h-11 gap-3 px-2 py-1.5 text-sm font-normal text-muted-foreground" data-category-add-child @click="emit('add')">
    <span class="grid size-7 shrink-0 place-items-center rounded-full border border-dashed border-muted-foreground/60"><Plus class="size-3.5" /></span>
    {{ t('subcatScreen.addChild') }}
  </Button>
</template>

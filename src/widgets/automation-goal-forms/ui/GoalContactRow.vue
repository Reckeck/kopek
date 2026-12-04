<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { ContactPicker } from '@/features/contact-select'
import { Button } from '@/shared/ui/button'
import { PICKER_ROW } from '@/shared/ui/interactive'

/** «От кого» of a regular income (Q76) as one of the form's rows: the name on the left, the contact and `›` on the right. */
const props = defineProps<{ id: string; label: string; placeholder: string }>()
const model = defineModel<string>({ default: '' })
</script>

<template>
  <ContactPicker :id="props.id" v-model="model">
    <template #trigger="{ contact }">
      <Button
        :id="props.id"
        type="button"
        variant="row"
        :class="[PICKER_ROW, 'h-11 min-h-0 min-w-0 py-0 text-body']"
        data-contact-row
      >
        <span class="shrink-0 text-muted-foreground">{{ props.label }}</span>
        <span class="ml-auto min-w-0 truncate text-right font-medium" :class="!contact && 'text-muted-foreground'">
          {{ contact?.name ?? props.placeholder }}
        </span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
  </ContactPicker>
</template>

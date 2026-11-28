<script setup lang="ts">
import { ref } from 'vue'
import { ChevronRight } from 'lucide-vue-next'

import { ContactEditor } from '@/features/contact-edit'
import { ContactPicker } from '@/features/contact-select'
import { Button } from '@/shared/ui/button'

/**
 * The counterparty of a new operation: the contact picker with «+ Новый контакт» at its end (board 05 «Новый
 * контрагент» → the contact editor, board 848944). The saved contact is picked at once. `kind` starts a new contact as
 * that kind (an employer: a company, Q76); `label` draws the field as a settings row («От кого   ООО Ромашка ›»).
 */
const props = defineProps<{ id?: string; invalid?: boolean; kind?: ContactKind; label?: string; placeholder?: string }>()
const model = defineModel<string>({ default: '' })
const creating = ref(false)
const name = ref('')
function create(typed: string) {
  name.value = typed
  creating.value = true
}
</script>

<template>
  <ContactPicker :id="props.id" v-model="model" :invalid="props.invalid" creatable @create="create">
    <template v-if="props.label" #trigger="{ contact }">
      <Button
        :id="props.id"
        type="button"
        variant="ghost"
        class="h-auto min-h-11 w-full justify-between gap-3 rounded-none px-0 py-3 text-sm font-normal hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent"
        data-contact-row
      >
        <span class="shrink-0 text-muted-foreground">{{ props.label }}</span>
        <span class="ml-auto min-w-0 truncate text-right font-medium" :class="!contact && 'text-muted-foreground'">
          {{ contact?.name ?? props.placeholder ?? '' }}
        </span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </Button>
    </template>
  </ContactPicker>
  <ContactEditor v-model:open="creating" :name="name" :kind="props.kind" @saved="(contact) => (model = contact.id)" />
</template>

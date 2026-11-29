<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Input } from '@/shared/ui/input'

/** «Новая подкатегория в «Продукты»» under a parent's subcategories (board 494191): a name, Enter creates and picks it. */
const props = defineProps<{ parent: string; id: string; pending?: boolean }>()
const emit = defineEmits<{ create: [name: string] }>()
const { t } = useI18n()
const name = ref('')

function create() {
  const text = name.value.trim()
  if (!text || props.pending) return
  emit('create', text)
  name.value = ''
}
</script>

<template>
  <div class="grid gap-1.5 py-2 pl-7" data-category-new-child>
    <label :for="props.id" class="text-xs font-medium text-muted-foreground">{{ t('subcatPicker.newChild', { parent: props.parent }) }}</label>
    <Input
      :id="props.id"
      v-model="name"
      autocomplete="off"
      enterkeyhint="done"
      :placeholder="t('subcatPicker.newChildPlaceholder')"
      @keydown.enter.prevent.stop="create"
    />
    <p class="text-xs text-muted-foreground">{{ t('subcatPicker.newChildHint') }}</p>
  </div>
</template>

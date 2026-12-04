<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { PickerSearch } from '@/shared/ui/picker-search'

import { interactiveVariants } from '@/shared/ui/interactive'
import { matchingIcons } from '../../lib/category-look-draft'
import { Scroller } from '@/shared/ui/scroller'

/** «Иконка»: the search line and the grid of icons; the picked one is ink on white. */
const props = defineProps<{ picked: string | null }>()
const emit = defineEmits<{ pick: [name: string] }>()
const { t } = useI18n()
const query = ref('')
const icons = computed(() => matchingIcons(query.value, (name) => t(`categoryIcon.name.${name}`)))
</script>

<template>
  <div class="grid gap-3" data-category-icon-tab="icon">
    <PickerSearch v-model="query" :label="t('categoryIcon.search')" />
    <Scroller v-if="icons.length" class="grid max-h-60 grid-cols-5 gap-2 pr-1">
      <Button
        v-for="entry in icons"
        :key="entry.name"
        type="button"
        variant="bare"
        class="h-12 rounded-xl bg-muted p-0 [&_svg]:size-5"
        :class="[interactiveVariants({ kind: 'card' }), props.picked === entry.name && 'bg-foreground text-background']"
        :aria-label="t(`categoryIcon.name.${entry.name}`).split(',')[0]"
        :aria-pressed="props.picked === entry.name"
        :data-category-icon-pick="entry.name"
        @click="emit('pick', entry.name)"
      >
        <component :is="entry.icon" aria-hidden="true" />
      </Button>
    </Scroller>
    <p v-else class="py-6 text-center text-sm text-muted-foreground">{{ t('categoryIcon.noIcons') }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Zap } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { EmptyState } from '@/shared/ui/empty-state'

/**
 * The step after a new home (owner Q74, 29.11: «как ввести коммунальные?»): its utilities live on its page, so the
 * dialog offers to add the first item there right away — «Добавить коммунальные» — or to open the page as it is.
 */
const props = defineProps<{ name: string }>()
const emit = defineEmits<{ utilities: []; later: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="grid gap-4" data-new-property-next>
    <EmptyState compact :icon="Zap" :title="t('propertyNext.title', { name: props.name })" :description="t('propertyNext.text')" />
    <ButtonRow stack>
      <Button class="h-11 text-base" data-new-property-utilities @click="emit('utilities')">{{ t('propertyNext.utilities') }}</Button>
      <Button variant="outline" class="h-11 text-base" data-new-property-later @click="emit('later')">{{ t('propertyNext.later') }}</Button>
    </ButtonRow>
  </div>
</template>

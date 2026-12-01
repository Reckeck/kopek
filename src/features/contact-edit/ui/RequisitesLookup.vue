<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { lookupNumber, registryOf } from '../lib/requisites-lookup'
import { useRequisitesLookup } from '../model/use-requisites-lookup'

/**
 * «Заполнить по ИНН / VAT ID» (T150, ADR 08 §7): asks EGRUL or VIES only when pressed and sends only the number; the
 * answer fills the form for the user to check and save. Offline says «Нет сети», a captcha says to fill by hand.
 */
const props = defineProps<{ set: RequisiteSet; taxId: string; country: string }>()
const emit = defineEmits<{ found: [found: RequisitesFound] }>()
const { t } = useI18n()
const source = computed(() => registryOf(props.set))
const { lookup, errorKey, filledFrom } = useRequisitesLookup((found) => emit('found', found))
function run() {
  if (!source.value) return
  if (!props.taxId.trim()) {
    errorKey.value = 'requisitesLookup.typeNumber'
    return
  }
  lookup.mutate({ source: source.value, number: lookupNumber(source.value, props.taxId, props.country) })
}
</script>

<template>
  <div v-if="source" class="col-span-2 grid gap-1" data-requisites-lookup>
    <Button
      variant="outline"
      class="h-10 w-fit"
      :loading="lookup.isPending.value"
      :data-requisites-lookup-run="source"
      @click="run"
    >
      <Search class="size-4" />{{ t(`requisitesLookup.button.${source}`) }}
    </Button>
    <p class="text-xs text-muted-foreground">{{ t(`requisitesLookup.privacy.${source}`) }}</p>
    <p v-if="errorKey" class="text-sm text-destructive" role="alert" data-requisites-lookup-error>{{ t(errorKey) }}</p>
    <p v-else-if="filledFrom" class="text-sm text-success" data-requisites-lookup-filled>{{ t(`requisitesLookup.filled.${filledFrom}`) }}</p>
  </div>
</template>

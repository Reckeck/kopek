<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Scroller } from '@/shared/ui/scroller'

import { useContractPages } from '../model/use-contract-pages'
import ContractPageThumb from './ContractPageThumb.vue'
import ContractViewer from './ContractViewer.vue'

/**
 * The pages of a rent contract (mockup 1 and 3): a strip of thumbnails and «+» (photos, screenshots, PDF — any number).
 * A tap opens the fullscreen viewer on that page. Without a saved item there is nothing to attach to, so only the
 * hint is drawn.
 */
const props = defineProps<{ itemId?: string; title: string }>()
const { t } = useI18n()
const store = useContractPages(() => props.itemId)
const picker = ref<HTMLInputElement | null>(null)
const viewing = ref(false)
const at = ref(0)

function show(index: number) {
  at.value = index
  viewing.value = true
}
function pick(event: Event) {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  if (files.length) store.add.mutate(files)
}
</script>

<template>
  <div class="grid gap-2" data-contract-pages>
    <Scroller v-if="props.itemId" orientation="horizontal" class="flex gap-2 pb-1">
      <ContractPageThumb
        v-for="(page, index) in store.pages.value"
        :key="page.id"
        :page="page"
        :number="index + 1"
        :label="t('rentContract.page')"
        @click="show(index)"
      />
      <Button
        type="button"
        variant="outline"
        class="grid h-20 w-[60px] shrink-0 place-items-center rounded-lg border-dashed p-0 text-muted-foreground"
        :aria-label="t('rentContract.addPage')"
        :disabled="store.add.isPending.value"
        data-contract-add
        @click="picker?.click()"
      >
        <Plus class="size-5" />
      </Button>
      <input ref="picker" type="file" multiple accept="image/*,application/pdf" class="hidden" data-contract-input @change="pick" />
    </Scroller>
    <p v-else class="text-sm text-muted-foreground">{{ t('rentContract.pagesAfterSave') }}</p>
    <p v-if="props.itemId" class="text-xs text-muted-foreground">{{ t('rentContract.pagesHint') }}</p>
    <ContractViewer v-model:open="viewing" v-model:index="at" :pages="store.pages.value" :title="props.title" :actions="store" />
  </div>
</template>

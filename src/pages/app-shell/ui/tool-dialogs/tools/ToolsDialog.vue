<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight, Calculator, ChevronRight, TrendingUp } from 'lucide-vue-next'

import { useFavoriteCurrencies } from '@/entities/currency'
import { openConverter } from '@/shared/lib/converter'
import { openCalculator, openRates, toolsOpen } from '@/shared/lib/tools'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { ListRow } from '@/shared/ui/list-row'

/**
 * «Инструменты» (owner, 27.11; 2026-12-02: a small dialog, not a page): the calculator, the converter and the followed
 * rates, each a row that closes this list and opens its own dialog. The rates row names the followed codes.
 */
const { t } = useI18n()
const favorites = useFavoriteCurrencies()
const rates = computed(() => favorites.codes.value.map((code) => code.toUpperCase()).join(', ') || t('tools.ratesHint'))

const tools = computed(() => [
  { id: 'calculator', icon: Calculator, title: t('tools.calculator'), hint: t('tools.calculatorHint'), open: () => openCalculator() },
  { id: 'converter', icon: ArrowLeftRight, title: t('tools.converter'), hint: t('tools.converterHint'), open: () => openConverter() },
  { id: 'rates', icon: TrendingUp, title: t('tools.rates'), hint: rates.value, open: openRates },
])

function run(open: () => void) {
  toolsOpen.value = false
  open()
}
</script>

<template>
  <Dialog v-model:open="toolsOpen" :title="t('tools.title')" size="sheet" overlay="tools" plain>
    <div class="flex min-w-0 flex-col gap-3" data-tools-dialog>
      <p class="text-sm text-muted-foreground">{{ t('tools.lead') }}</p>
      <ul class="flex min-w-0 flex-col">
        <li v-for="tool in tools" :key="tool.id" class="min-w-0">
          <Button variant="ghost" size="block" class="h-auto w-full min-w-0 justify-start gap-3 whitespace-normal px-2 py-2 text-left" :data-tool="tool.id" @click="run(tool.open)">
            <ListRow :icon="tool.icon" :title="tool.title" :subtitle="tool.hint" size="large" class="min-w-0 flex-1" />
            <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Button>
        </li>
      </ul>
    </div>
  </Dialog>
</template>

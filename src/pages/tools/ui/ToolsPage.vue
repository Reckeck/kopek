<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ArrowLeftRight, Calculator, ChevronRight, TrendingUp } from 'lucide-vue-next'

import { useFavoriteCurrencies } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'

/**
 * «Инструменты» (owner, 27.11): the tools of the profile menu on a page of their own — the savings calculator, the
 * currency converter and the followed rates; each row opens its screen. The rates row names the followed codes.
 */
const { t } = useI18n()
const favorites = useFavoriteCurrencies()
const rates = computed(() => favorites.codes.value.map((code) => code.toUpperCase()).join(', ') || t('tools.ratesHint'))

const tools = computed(() => [
  { id: 'calculator', icon: Calculator, title: t('tools.calculator'), hint: t('tools.calculatorHint'), to: { name: 'money-calculator' } },
  { id: 'converter', icon: ArrowLeftRight, title: t('tools.converter'), hint: t('tools.converterHint'), to: { name: 'tools-converter' } },
  { id: 'rates', icon: TrendingUp, title: t('tools.rates'), hint: rates.value, to: { name: 'settings-rates' } },
])
</script>

<template>
  <div class="grid max-w-wide gap-4" data-tools-page>
    <p class="text-sm text-muted-foreground">{{ t('tools.lead') }}</p>
    <Card flush class="overflow-hidden" data-tour="tools-list">
      <ul class="grid">
        <li v-for="tool in tools" :key="tool.id" class="border-b border-border last:border-b-0">
          <Button as-child variant="ghost" size="block" class="w-full gap-3 rounded-none px-4">
            <RouterLink :to="tool.to" :data-tool="tool.id">
              <ListRow :icon="tool.icon" :title="tool.title" :subtitle="tool.hint" size="large" class="min-w-0 flex-1" />
              <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </RouterLink>
          </Button>
        </li>
      </ul>
    </Card>
  </div>
</template>

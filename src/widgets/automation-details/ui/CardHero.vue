<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { cn } from '@/shared/lib/utils'

import { cardIf, cardNext } from '../lib/card-view'

/**
 * The head of a rule's card (boards 478859, 1032993): «Правило включено», its name, when it fires next,
 * «Проверить» (the check on the past) and «Выключить» / «Включить».
 */
const props = defineProps<{
  card: AutomationCard
  names: { store: (id: string) => string; category: (key: string) => string }
}>()
const emit = defineEmits<{ check: []; toggle: [] }>()
const { t } = useI18n()

const line = computed(() => {
  if (!props.card.active) return t('automationCard.hero.off')
  if (props.card.trigger.kind === 'transaction') return t('automationCard.hero.onEvent', { event: cardIf(props.card.trigger, props.names, t) })
  return props.card.next_at ? t('automationCard.hero.next', { date: cardNext(props.card.next_at, t) }) : t('automationCard.hero.manual')
})
</script>

<template>
  <div :class="cn('grid gap-4 rounded-xl p-5', props.card.active ? 'bg-success-soft' : 'bg-muted')" data-automation-hero>
    <div class="grid min-w-0 gap-1">
      <p class="text-sm text-muted-foreground">{{ t(props.card.active ? 'automationCard.hero.on' : 'automationCard.hero.offTitle') }}</p>
      <p class="figure break-words">{{ props.card.name }}</p>
      <p class="text-sm text-muted-foreground">{{ line }}</p>
    </div>
    <ButtonRow>
      <Button variant="outline" class="h-11" data-automation-check @click="emit('check')">{{ t('automationCard.hero.check') }}</Button>
      <Button variant="outline" class="h-11" data-automation-switch @click="emit('toggle')">
        {{ t(props.card.active ? 'automationCard.hero.turnOff' : 'automationCard.hero.turnOn') }}
      </Button>
    </ButtonRow>
  </div>
</template>

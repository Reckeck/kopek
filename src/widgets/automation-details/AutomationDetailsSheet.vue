<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronLeft } from 'lucide-vue-next'

import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { EntityBack } from '@/shared/ui/entity-link'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/shared/ui/sheet'
import { useIsPhone } from '@/shared/lib/phone'
import { cn } from '@/shared/lib/utils'

import AutomationCard from './ui/AutomationCard.vue'

/**
 * A rule's card (boards 478859 phone, 1032993 desktop; «Automation — done») as a screen with «‹» on a phone, a drawer on
 * the right elsewhere; «Правила и схемы» on a desktop shows the same card in its detail panel (`AutomationDetailsPanel`).
 */
const props = defineProps<{ automationId: string | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const phone = useIsPhone()
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent overlay="entity-automation" side="right" :hide-close="phone" class="flex w-full flex-col gap-0 p-0 max-sm:overflow-y-auto sm:max-w-[480px]" data-automation-card
      :data-entity-card="props.automationId ? `automation:${props.automationId}` : undefined"
    >
      <AutomationCard v-if="props.automationId" :automation-id="props.automationId" :open="open" @close="open = false">
        <template #head="{ title, menu }">
          <header :class="cn('flex shrink-0 items-center gap-1', phone ? 'h-14 px-2' : 'px-6 pt-5 pb-3 pe-12')">
            <Button v-if="phone" variant="ghost" size="icon" class="touch-hit" :aria-label="t('actions.close')" @click="open = false">
              <ChevronLeft class="size-5" />
            </Button>
            <SheetTitle :class="cn('min-w-0 flex-1 truncate font-semibold', phone ? 'text-xl' : 'text-lg')">{{ title }}</SheetTitle>
            <SheetDescription class="sr-only">{{ t('automationCard.subtitle') }}</SheetDescription>
            <ActionMenu v-if="menu.length" :actions="menu" :label="t('automations.actions')" data-automation-card-actions />
          </header>
          <EntityBack class="mx-4 mb-1" />
        </template>
      </AutomationCard>
    </SheetContent>
  </Sheet>
</template>

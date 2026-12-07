<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Link2Off } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { useHeldWhileClosed } from '@/shared/lib/close-reset'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { ENTITY_ICONS, EntityBack, useEntityActions } from '@/shared/ui/entity-link'
import { EmptyState } from '@/shared/ui/empty-state'
import { SectionState } from '@/shared/ui/section-state'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { Scroller } from '@/shared/ui/scroller'

import type { EntitySheetProps } from './entity-sheet.types'
import { useEntityName } from './model/use-entity-name'
import EntityRelations from './ui/EntityRelations.vue'

/** The card of any entity without a page of its own: name, main figure, links, actions. */
const props = withDefaults(defineProps<EntitySheetProps>(), { loading: false, error: undefined })
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const phone = useIsPhone()
const nameOf = useEntityName()
const actionsOf = useEntityActions()

/** Closing clears the address the card is drawn from: the sliding sheet keeps the card it showed. */
const card = useHeldWhileClosed(open, () => props.card)
const title = computed(() => (card.value ? nameOf(card.value.target, card.value.title) : ''))
const actions = computed(() => (card.value && !card.value.missing ? actionsOf(card.value.target, title.value).filter((action) => !action.hidden) : []))
/** One row fits three short labels on a phone; a longer one («Все напоминания») gets the first row to itself. */
const LABEL_FITS = { 2: 18, 3: 11 } as Record<number, number>
const stacked = computed(
  () => actions.value.length > 3 || actions.value.some((action) => action.label.length > (LABEL_FITS[actions.value.length] ?? 40)),
)
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent overlay="entity-card"
      :side="phone ? 'bottom' : 'right'"
      class="w-full sm:max-w-md"
      :class="phone && 'max-h-[85dvh]'"
      data-tour="entity-card"
      :data-entity-card="card ? `${card.target.kind}:${card.target.id}` : undefined"
    >
      <Scroller class="flex min-h-0 flex-1 flex-col gap-4">
      <SheetHeader class="pr-12">
        <SheetTitle class="flex min-w-0 items-center gap-2">
          <component :is="ENTITY_ICONS[card.target.kind]" v-if="card" class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span class="truncate">{{ title || t('entity.loading') }}</span>
        </SheetTitle>
        <SheetDescription>
          {{ card ? t(`entity.kind.${card.target.kind}`) : '' }}
          <template v-if="card?.archived"> · {{ t('entity.archived') }}</template>
        </SheetDescription>
      </SheetHeader>

      <div class="grid gap-5 px-4 pb-6 text-sm">
        <EntityBack />

        <SectionState :loading="props.loading && !card" :error="props.error" skeleton="list" :rows="4" compact>
          <EmptyState
            v-if="card?.missing"
            :icon="Link2Off"
            :title="t('entity.missing.title')"
            :description="t('entity.missing.description')"
            compact
          />
          <template v-else-if="card">
            <p v-if="card.value && card.currency" class="text-2xl font-semibold tabular-nums">
              <Money :amount="card.value" :currency="card.currency" />
            </p>

            <ButtonRow v-if="actions.length" :stack="stacked" data-tour="entity-actions">
              <Button
                v-for="action in actions"
                :key="action.id"
                :variant="action.destructive ? 'destructive' : 'outline'"
                size="sm"
                :data-entity-action="action.id"
                @click="action.run?.()"
              >
                <component :is="action.icon" class="size-4" />
                {{ action.label }}
              </Button>
            </ButtonRow>

            <EntityRelations v-if="card.groups.length" :groups="card.groups" />
            <p v-else class="text-xs text-muted-foreground">{{ t('entity.noRelations') }}</p>
          </template>
        </SectionState>
      </div>
      </Scroller>
    </SheetContent>
  </Sheet>
</template>

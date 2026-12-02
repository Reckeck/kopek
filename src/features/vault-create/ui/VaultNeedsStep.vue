<script setup lang="ts">
import { CircleHelp } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { useTour, VAULT_NEEDS_TOUR } from '@/shared/lib/tour'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { LevelCards } from '@/shared/ui/level-cards'
import { MODULE_ENTRIES, type ModuleEntryId, ModuleRow } from '@/shared/ui/module-row'

/**
 * The third step of the create wizard, «Что нужно» (spec app-levels D5): how much to show, and which modules to turn on.
 * Both answers are written to the new vault; Settings › «Уровень и модули» changes them later.
 */
const level = defineModel<UiLevel>('level', { required: true })
const modules = defineModel<Record<ModuleEntryId, boolean>>('modules', { required: true })
const { t } = useI18n()
const tour = useTour()

function setModule(id: ModuleEntryId, on: boolean) {
  modules.value = { ...modules.value, [id]: on }
}
</script>

<template>
  <div class="grid gap-5" data-vault-needs>
    <section class="grid gap-2" data-tour="vault-needs-level">
      <div class="flex items-start justify-between gap-2">
        <div class="grid gap-1">
          <h3 class="text-sm font-medium">{{ t('levels.title') }}</h3>
          <p class="text-sm text-muted-foreground">{{ t('levels.subtitle') }}</p>
        </div>
        <Button variant="ghost" size="icon" type="button" :aria-label="t('vaultCreate.needsTour')" :title="t('vaultCreate.needsTour')" @click="tour.start(VAULT_NEEDS_TOUR)">
          <CircleHelp class="size-4" />
        </Button>
      </div>
      <LevelCards v-model="level" />
    </section>

    <section class="grid gap-2" data-tour="vault-needs-modules">
      <div class="grid gap-1">
        <h3 class="text-sm font-medium">{{ t('levels.modules.title') }}</h3>
        <p class="text-sm text-muted-foreground">{{ t('levels.modules.subtitle') }}</p>
      </div>
      <Card flush class="overflow-hidden">
        <div class="flex flex-col divide-y divide-border px-4">
          <ModuleRow
            v-for="entry in MODULE_ENTRIES"
            :id="`vault-module-${entry.id}`"
            :key="entry.id"
            :model-value="modules[entry.id]"
            :icon="entry.icon"
            :title="t(`levels.module.${entry.id}.title`)"
            :description="t(`levels.module.${entry.id}.hint`)"
            :data-vault-module="entry.id"
            @update:model-value="(on: boolean) => setModule(entry.id, on)"
          >
            <template v-if="entry.id === 'crypto'" #note>
              <p v-if="modules.crypto" class="text-xs text-muted-foreground" data-vault-crypto-note>
                {{ t('cryptoModule.settingsLocked') }}
              </p>
            </template>
          </ModuleRow>
        </div>
      </Card>
    </section>
  </div>
</template>

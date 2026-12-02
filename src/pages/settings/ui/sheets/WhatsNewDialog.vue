<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight, List, Sparkles, TrendingUp } from 'lucide-vue-next'

import { WHATS_NEW } from '@/shared/config/whats-new'
import { useAreas, withoutHiddenAreas } from '@/shared/lib/areas'
import { useCryptoModule, withoutHiddenModule } from '@/shared/lib/crypto-module'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { ListRow } from '@/shared/ui/list-row'

/**
 * «Что нового · 2.8» (board 397584): the newest changes, each a title with its first line under it, and «Понятно».
 * The whole list lives in `whats-new.ts`; the sheet shows the latest three.
 */
const props = defineProps<{ version: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const ICONS = [ArrowLeftRight, List, TrendingUp]
/** News of a hidden area (the crypto module, the advanced level, «Бизнес», «Имущество») are not shown. */
const crypto = useCryptoModule()
const areas = useAreas()
const items = computed(() =>
  withoutHiddenAreas(withoutHiddenModule(WHATS_NEW, crypto.on.value), areas.on.value).slice(0, 3).map((entry, index) => ({
    id: entry.id,
    icon: ICONS[index] ?? Sparkles,
    title: t(`whatsNew.${entry.id}.title`),
    hint: entry.points[0] ? t(`whatsNew.${entry.id}.${entry.points[0].key}`) : '',
  })),
)
const title = computed(() => (props.version ? t('settingsScreen.whatsNewTitle', { version: props.version }) : t('whatsNew.title')))
</script>

<template>
  <Dialog v-model:open="open" :title="title" size="sheet" plain overlay="settings-whats-new">
    <div class="grid gap-4" data-settings-whats-new>
      <div class="flex flex-col divide-y divide-border">
        <ListRow
          v-for="item in items"
          :key="item.id"
          size="large"
          :icon="item.icon"
          :title="item.title"
          :subtitle="item.hint"
          class="[&_[data-list-row-subtitle]]:whitespace-normal"
        />
      </div>
      <Button size="lg" class="w-full" @click="open = false">{{ t('settingsScreen.gotIt') }}</Button>
    </div>
  </Dialog>
</template>

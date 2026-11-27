<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { storeIcon } from '@/shared/lib/store-icons'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * The colour row of «Цвет и заметка» (board 525572, «Colours»): 28 px circles spread over the width, the picked one
 * ringed in ink; the first is «нет» on the sunken tone. Under it the account's icon as the lists will show it.
 */
const props = defineProps<{ swatches: string[]; store: Store }>()
const model = defineModel<string>({ required: true })
const { t } = useI18n()
</script>

<template>
  <div class="grid gap-3">
    <div class="flex items-center justify-between gap-1" data-account-colors>
      <Button
        v-for="swatch in props.swatches"
        :key="swatch || 'none'"
        type="button"
        variant="ghost"
        size="icon"
        :aria-pressed="model === swatch"
        :aria-label="swatch ? swatch : t('accountSettings.noColor')"
        class="rounded-full hover:bg-transparent"
        :data-account-color="swatch || 'none'"
        @click="model = swatch"
      >
        <span
          class="size-7 rounded-full border"
          :class="[model === swatch ? 'border-[3px] border-foreground' : 'border-border', !swatch && 'bg-muted']"
          :style="swatch ? { backgroundColor: swatch } : undefined"
        />
      </Button>
    </div>
    <div class="flex items-center gap-3 rounded-lg border border-border px-3 py-2" data-account-color-preview>
      <IconBadge :icon="storeIcon(props.store)" size="md" :style="model ? { color: model } : undefined" />
      <span class="min-w-0 truncate text-base font-medium">{{ props.store.name }}</span>
    </div>
  </div>
</template>

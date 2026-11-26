<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation } from '@tanstack/vue-query'

import { useSettingsStore } from '@/shared/store/settings'
import { Card } from '@/shared/ui/card'
import { Switch } from '@/shared/ui/switch'

import { AUTO_KINDS, type AutoKind, categoryCfg, withAuto } from '../lib/reminder'

/**
 * «Сами из данных» (board 1030089): which reminders come from the data by themselves — loan payments,
 * a deposit's end, bonuses burning, a debt, a goal — and how far ahead. Kept in the vault's
 * notification settings (`auto_reminders`, `lead_days`).
 */
const { t } = useI18n()
const settings = useSettingsStore()
const notifications = computed(() => settings.vault?.notifications ?? null)
const rows = computed(() => {
  const current = notifications.value
  return current ? AUTO_KINDS.map((kind) => categoryCfg(current, kind)) : []
})

const lead = (cfg: NoticeCategoryCfg) =>
  cfg.lead_days ? t('reminder.fromData.lead', { n: cfg.lead_days }, cfg.lead_days) : t('reminder.fromData.onDay')

const toggle = useMutation({
  mutationFn: ({ cfg, on }: { cfg: NoticeCategoryCfg; on: boolean }) =>
    settings.updateVault({ notifications: withAuto(notifications.value as NotificationSettings, cfg, on) }),
  meta: { error: 'settings.saveFailed', success: 'settings.saved' },
})
</script>

<template>
  <Card v-if="rows.length" flush class="overflow-hidden" data-auto-reminders>
    <h2 class="px-4 pt-4 pb-2 text-base font-medium">{{ t('reminder.fromData.title') }}</h2>
    <ul class="px-4 pb-3">
      <li v-for="cfg in rows" :key="cfg.category" class="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0" :data-auto-kind="cfg.category">
        <span class="grid min-w-0 flex-1">
          <span class="text-base font-medium">{{ t(`reminder.fromData.${cfg.category as AutoKind}`) }}</span>
          <span v-if="cfg.auto_reminders" class="text-sm text-muted-foreground">{{ lead(cfg) }}</span>
        </span>
        <Switch
          class="shrink-0"
          :model-value="cfg.auto_reminders"
          :disabled="toggle.isPending.value"
          :aria-label="t('reminder.fromData.toggle', { name: t(`reminder.fromData.${cfg.category as AutoKind}`) })"
          @update:model-value="(on) => toggle.mutate({ cfg, on })"
        />
      </li>
    </ul>
  </Card>
</template>

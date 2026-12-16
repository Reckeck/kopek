<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { EyeOff, HandCoins, Landmark, Smartphone } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * What reading notifications means, before the system is asked (spec bank-push D11): the system's own words promise the
 * app every notification, so the window says what is really read, what is thrown away and where the rest stays.
 */
const props = defineProps<{ granted: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ agree: [] }>()
const { t } = useI18n()
const POINTS = [
  { id: 'banks', icon: Landmark },
  { id: 'codes', icon: EyeOff },
  { id: 'device', icon: Smartphone },
  { id: 'confirm', icon: HandCoins },
] as const
</script>

<template>
  <Dialog v-model:open="open" overlay="bank-disclosure" size="sm" :title="t('bankPush.disclosure.title')" :description="t('bankPush.disclosure.body')">
    <ul class="grid gap-4" data-bank-disclosure>
      <li v-for="point in POINTS" :key="point.id" class="flex items-start gap-3">
        <IconBadge :icon="point.icon" size="md" />
        <span class="grid min-w-0 gap-0.5">
          <span class="text-base font-medium">{{ t(`bankPush.disclosure.${point.id}`) }}</span>
          <span class="text-sm text-muted-foreground">{{ t(`bankPush.disclosure.${point.id}Hint`) }}</span>
        </span>
      </li>
    </ul>
    <template #footer>
      <Button data-bank-agree @click="emit('agree')">{{ t(props.granted ? 'bankPush.disclosure.turnOn' : 'bankPush.disclosure.agree') }}</Button>
      <Button variant="outline" @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>

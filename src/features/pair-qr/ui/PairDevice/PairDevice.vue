<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleHelp, QrCode, ScanLine } from 'lucide-vue-next'

import { notify } from '@/shared/lib/notify'
import { PAIR_DEVICE_TOUR, useTour } from '@/shared/lib/tour'
import { Button } from '@/shared/ui/button'
import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'

import { ScanQr } from '../ScanQr'
import { ShowQr } from '../ShowQr'

/**
 * «Добавить устройство»: first the choice — show a code on this device or connect to the other one — then the
 * screen of that choice. Both ends say `paired` once the other device is in.
 */
const props = defineProps<{ purpose: PairQrPurpose }>()
const emit = defineEmits<{ paired: []; close: [] }>()

const { t } = useI18n()
const tour = useTour()
const side = ref<'show' | 'join' | null>(null)

function pick(value: string | null) {
  if (value === 'show' || value === 'join') side.value = value
}

function paired() {
  notify.success('pairQr.show.done')
  emit('paired')
}
</script>

<template>
  <div class="flex flex-col gap-4" data-pair-device :data-side="side ?? 'choose'">
    <Button
      variant="ghost"
      size="icon"
      class="-mb-2 self-end"
      :aria-label="t('pairQr.tour')"
      :title="t('pairQr.tour')"
      data-pair-tour
      @click="tour.start(PAIR_DEVICE_TOUR)"
    >
      <CircleHelp class="size-5" />
    </Button>
    <template v-if="side === null">
      <ChoiceCards :model-value="null" :label="t('pairQr.add.title')" data-tour="pair-qr-choice" @update:model-value="pick">
        <ChoiceCard value="show" :icon="QrCode" :title="t('pairQr.add.showTitle')" :description="t('pairQr.add.showText')" data-pair-show />
        <ChoiceCard value="join" :icon="ScanLine" :title="t('pairQr.add.joinTitle')" :description="t('pairQr.add.joinText')" data-pair-join />
      </ChoiceCards>
      <Button variant="outline" class="self-center" @click="emit('close')">{{ t('actions.cancel') }}</Button>
    </template>
    <template v-else>
      <ShowQr v-if="side === 'show'" :purpose="props.purpose" @cancel="side = null" @done="paired" />
      <template v-else>
        <ScanQr :purpose="props.purpose" @connected="paired" />
        <Button variant="outline" class="self-center" @click="side = null">{{ t('pairQr.add.back') }}</Button>
      </template>
    </template>
  </div>
</template>

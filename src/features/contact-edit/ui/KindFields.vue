<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SwitchRow } from '@/shared/ui/switch-row'

import type { KindSections } from '../lib/contact-draft'

/**
 * The own fields of a person and of an exchanger (owner 27.11, Q28): a person's «День рождения» (the phone stays a
 * requisite); an exchanger's «Где работает» (platform) and «P2P» (a trader on a platform, not an office).
 */
const sections = defineModel<KindSections>({ required: true })
const props = defineProps<{ kind: ContactKind }>()
const { t } = useI18n()
const birthday = computed({
  get: () => sections.value.person.birthday ?? '',
  set: (value: string | null) => (sections.value = { ...sections.value, person: { birthday: value || undefined } }),
})
const platform = computed({
  get: () => sections.value.exchanger.platform,
  set: (value: string | number) => (sections.value = { ...sections.value, exchanger: { ...sections.value.exchanger, platform: String(value) } }),
})
const p2p = computed({
  get: () => sections.value.exchanger.p2p,
  set: (value: boolean) => (sections.value = { ...sections.value, exchanger: { ...sections.value.exchanger, p2p: value } }),
})
</script>

<template>
  <DateTimePicker
    v-if="props.kind === 'person'"
    id="contact-birthday"
    v-model="birthday"
    mode="date"
    class="border-b border-border"
    :row-label="t('contactKinds.birthday')"
    :placeholder="t('contactKinds.noBirthday')"
    data-contact-birthday
  />
  <div v-else-if="props.kind === 'exchanger'" class="grid gap-1" data-contact-exchanger>
    <FormField for="contact-platform" :label="t('contactKinds.platform')" :hint="t('contactKinds.platformHint')">
      <Input id="contact-platform" v-model="platform" class="h-12 text-base" autocomplete="off" data-contact-platform />
    </FormField>
    <SwitchRow id="contact-p2p" v-model="p2p" plain :label="t('contactKinds.p2p')" :hint="t('contactKinds.p2pHint')" />
  </div>
</template>

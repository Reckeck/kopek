<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { PickerSheet } from '@/shared/ui/picker-sheet'

import { PICKER_COUNTRIES, countryName, setOf } from '../lib/company-fields'

/**
 * «Страна · Россия ›» of a company (board 859633 / 1014630): the countries by name, each with the requisites its set
 * asks for («ИНН · КПП · ОГРН или ОГРНИП · р/с и БИК»); a search finds a country by name or code.
 */
const model = defineModel<string>({ required: true })
const props = defineProps<{ invalid?: boolean }>()
const { t, locale } = useI18n()
const open = ref(false)
const search = ref('')
const rows = computed(() =>
  PICKER_COUNTRIES.map((code) => ({ code, name: countryName(code, locale.value), set: setOf(code) })),
)
const found = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return needle ? rows.value.filter((row) => row.name.toLowerCase().includes(needle) || row.code.toLowerCase() === needle) : rows.value
})
const label = (code: string) => {
  const name = countryName(code, locale.value)
  return setOf(code) === 'eu' ? `${name} · ${t('companyFields.eu')}` : name
}
function pick(code: string) {
  model.value = code
  open.value = false
}
</script>

<template>
  <PickerSheet v-model:open="open" v-model:search="search" overlay="contact-country" :title="t('companyFields.field.country')" :search-label="t('companyFields.countrySearch')">
    <template #trigger>
      <Button
        type="button"
        variant="ghost"
        class="h-auto min-h-11 w-full justify-between gap-3 rounded-none border-b border-border px-0 py-3 text-left font-normal hover:bg-transparent
          active:bg-transparent data-[state=open]:bg-transparent"
        :class="props.invalid && 'border-destructive'"
        data-contact-country
      >
        <span class="shrink-0 text-body text-muted-foreground">{{ t('companyFields.field.country') }}<span class="text-destructive"> *</span></span>
        <span class="ml-auto min-w-0 truncate text-right text-body font-medium">{{ model ? label(model) : t('companyFields.noCountry') }}</span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
    <Button
      v-for="row in found"
      :key="row.code"
      type="button"
      variant="ghost"
      class="h-auto w-full justify-between gap-3 px-2 py-2.5 text-left font-normal"
      :aria-pressed="row.code === model"
      :data-contact-country-item="row.code"
      @click="pick(row.code)"
    >
      <span class="grid min-w-0">
        <span class="truncate text-sm font-medium">{{ label(row.code) }}</span>
        <span class="truncate text-xs text-muted-foreground">{{ t(`companyFields.setHint.${row.set}`) }}</span>
      </span>
      <Check v-if="row.code === model" class="size-4 shrink-0" />
    </Button>
  </PickerSheet>
</template>

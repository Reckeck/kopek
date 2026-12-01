<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Tag, X } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { quickBusiness, withBusiness } from '../../lib/quick-business'
import { hasPeriod, type QuickFormState } from '../../lib/quick-form'
import { useQuickBusiness } from '../../model/use-quick-business'

/**
 * «Деловая» among the chips (board «Quick add — business expense»): lit with × on a business account (× makes this
 * one personal), an outline chip elsewhere that marks it business. Only while the business taxes block is on.
 */
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
const business = useQuickBusiness(form)
const lit = computed(() => quickBusiness(form.value, business.accountBusiness.value))
/** A business account's income is sorted by its kind chips instead (board «Quick add — business income»). */
const shown = computed(
  () => business.on.value && hasPeriod(form.value.kind) && !(form.value.kind === 'topup' && business.accountBusiness.value),
)
const set = (on: boolean) => (form.value = withBusiness(form.value, on, business.accountBusiness.value))
</script>

<template>
  <template v-if="shown">
    <span v-if="lit" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary pl-3 text-sm text-primary-foreground" data-quick-business-chip="on">
      <Tag class="size-4" aria-hidden="true" />
      {{ t('quickBusiness.chip') }}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        class="rounded-full text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
        :aria-label="t('quickBusiness.personal')"
        data-quick-business-clear
        @click="set(false)"
      >
        <X class="size-4" />
      </Button>
    </span>
    <Button
      v-else
      type="button"
      variant="outline"
      class="h-9 gap-1.5 rounded-full bg-card px-3 text-sm font-normal text-foreground [&_svg]:size-4"
      data-quick-business-chip="off"
      @click="set(true)"
    >
      <Tag aria-hidden="true" />{{ t('quickBusiness.chip') }}
    </Button>
  </template>
</template>

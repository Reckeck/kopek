<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useDocumentPacks, useDocumentSettings, useDocumentTemplates } from '@/entities/document'
import { formatNumber, SeriesDialog, seriesOf, SigningDialog } from '@/features/document-settings-edit'

import PackCompare from '../parts/PackCompare.vue'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'

/**
 * «Документы» (T148, ADR 08, design-misc-q3): the country packs compared, the numbering of each series, how documents
 * are signed, and the user's own templates.
 */
const { t } = useI18n()
const packs = useDocumentPacks()
const settings = useDocumentSettings()
const templates = useDocumentTemplates()
const year = new Date().getFullYear()
const seriesOpen = ref(false)
const seriesId = ref('ru')
const signingOpen = ref(false)
const signer = computed(() => settings.data.value?.signing.signer.full_name || t('documentSettings.noSigner'))
function openSeries(id: string) {
  seriesId.value = id
  seriesOpen.value = true
}
</script>

<template>
  <div class="grid gap-4" data-settings-documents data-tour="settings-documents">
    <SettingsCard :title="t('documentSettings.packs')">
      <template #top><PackCompare :packs="packs.data.value ?? []" /></template>
    </SettingsCard>
    <SettingsCard v-if="settings.data.value" :title="t('documentSettings.numbering')">
      <SettingsRow
        v-for="pack in packs.data.value ?? []"
        :key="pack.id"
        :label="t(`documents.pack.${pack.id}`)"
        :value="formatNumber(seriesOf(settings.data.value, pack.id).invoice_mask, year, 1)"
        :data-series-row="pack.id"
        @click="openSeries(pack.id)"
      />
    </SettingsCard>
    <SettingsCard v-if="settings.data.value" :title="t('documentSettings.signing')">
      <SettingsRow :label="t('documentSettings.signerName')" :value="signer" data-signing-row @click="signingOpen = true" />
      <SettingsRow
        :label="t('documentSettings.stamp')"
        :value="t(settings.data.value.signing.stamp ? 'documentSettings.yes' : 'documentSettings.no')"
        @click="signingOpen = true"
      />
    </SettingsCard>
    <SettingsCard :title="t('docTemplates.title')">
      <SettingsRow
        :label="t('documentSettings.ownTemplates')"
        :value="String(templates.data.value?.length ?? 0)"
        :to="{ name: 'document-templates' }"
      />
    </SettingsCard>
    <SeriesDialog v-if="settings.data.value" v-model:open="seriesOpen" :series-id="seriesId" :settings="settings.data.value" />
    <SigningDialog v-if="settings.data.value" v-model:open="signingOpen" :settings="settings.data.value" />
  </div>
</template>

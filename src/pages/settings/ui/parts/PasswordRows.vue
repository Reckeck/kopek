<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSecurity } from '../../model/use-security'
import ChangePasswordDialog from '../sheets/ChangePasswordDialog.vue'
import RemovePasswordDialog from '../sheets/RemovePasswordDialog.vue'
import SetPasswordDialog from '../sheets/SetPasswordDialog.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * The password rows of «Защита» and «Хранилище»: a vault without a password offers «Задать пароль», one with a
 * password «Сменить пароль» and «Убрать пароль». Level 3 cannot be lowered (its exchange keys would end up under
 * a key anyone can derive), so it has no «Убрать пароль». Each opens its sheet; the rows follow the vault's status.
 */
const { t } = useI18n()
const security = useSecurity()
const setOpen = ref(false)
const changeOpen = ref(false)
const removeOpen = ref(false)
</script>

<template>
  <SettingsRow v-if="!security.hasPassword.value" :label="t('settingsScreen.password.set')" data-password-set @click="setOpen = true" />
  <template v-else>
    <SettingsRow :label="t('settingsScreen.security.changePassword')" data-password-change @click="changeOpen = true" />
    <SettingsRow
      v-if="security.level.value !== 'crypto'"
      :label="t('settingsScreen.password.removeRow')"
      data-password-remove
      @click="removeOpen = true"
    />
  </template>
  <SetPasswordDialog v-model:open="setOpen" />
  <ChangePasswordDialog v-model:open="changeOpen" />
  <RemovePasswordDialog v-model:open="removeOpen" />
</template>

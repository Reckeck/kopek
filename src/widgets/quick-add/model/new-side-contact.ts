import { ref } from 'vue'

import type { TransferSide } from '@/features/transaction-create'

/**
 * «+ Новый контакт» asked in a transfer side's picker (Q77): the side and the typed name. The picker's list closes with
 * its popover, so the contact editor lives in the quick add itself (`QuickSideContactEditor`) and waits for this.
 */
export const newSideContact = ref<{ side: TransferSide; name: string } | null>(null)

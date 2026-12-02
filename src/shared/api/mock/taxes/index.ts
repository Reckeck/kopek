/** The mock's tax report commands: the personal taxes and the taxes paid. */
import type { MockCommands } from '../core'
import { taxesPaidCommands } from './paid'
import { personalTaxCommands } from './personal'

export const taxReportCommands: MockCommands = { ...personalTaxCommands, ...taxesPaidCommands }

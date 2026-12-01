import { keepPreviousData, type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { type MaybeRefOrGetter, toValue } from 'vue'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'
import { txId } from '@/shared/lib/transactions'

/** A car's log or ОСАГО changed: the wallet, the tree, the reminders and the costs read them. */
function refresh(queryClient: QueryClient) {
  for (const queryKey of [['stores'], ['store'], ['reminders'], ['upcoming'], ['vehicle-costs'], ...LEDGER_KEYS])
    void queryClient.invalidateQueries({ queryKey })
}

/** What owning the car costs per month and per km, and the month's fuel (ADR 09). */
export const useVehicleCosts = (storeId: MaybeRefOrGetter<string>) =>
  useQuery({
    queryKey: ['vehicle-costs', storeId],
    queryFn: () => call<CarCosts>('vehicle_costs', { storeId: toValue(storeId) }),
    placeholderData: keepPreviousData,
  })

export interface ServiceRecord {
  store: Store
  date: string
  km: number | null
  amount: string
  currency: string
  work: string
  /** The account it was paid from; empty = paid elsewhere (only the log line). */
  payFrom: string
  remind: boolean
}

const DETAILS: KindDetails = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null }

/** The payment of a service, linked to the car (plan G4), in the «Транспорт» category. */
function paymentOf(record: ServiceRecord): TransactionInput {
  return {
    type: 'payment',
    common: {
      timestamp: new Date(`${record.date}T12:00`).toISOString(),
      comment: record.work,
      categories: ['transport'],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
      property_id: record.store.id,
    },
    store_id: record.payFrom,
    asset: {
      symbol: record.currency.toUpperCase(),
      name: record.currency.toUpperCase(),
      coingecko_id: null,
      chain: null,
      contract: null,
    },
    amount: record.amount,
    fee: null,
    to: null,
    details: DETAILS,
  }
}

/**
 * «Записать» (board «Vehicle service»): the payment first when an account is picked, then the log line with its id.
 * «Отменить» puts the car's info back and deletes the payment.
 */
export function useServiceRecord() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (record: ServiceRecord) => {
      const previous = record.store.property?.car ?? null
      const paid =
        record.payFrom && record.amount
          ? await call<Transaction>('add_transaction', { input: paymentOf(record) })
          : null
      const transactionId = paid ? txId(paid) : null
      const store = await call<Store>('vehicle_service_record', {
        input: {
          store_id: record.store.id,
          date: record.date,
          km: record.km,
          amount: record.amount || null,
          currency: record.currency.toLowerCase(),
          work: record.work,
          transaction_id: transactionId,
          remind: record.remind,
        },
      })
      return { store, previous, transactionId }
    },
    onSettled: () => refresh(queryClient),
    meta: {
      error: 'car.failed',
      success: 'vehicleLog.recorded',
      undo: async (data: unknown) => {
        const { store, previous, transactionId } = data as {
          store: Store
          previous: CarInfo | null
          transactionId: string | null
        }
        await call('vehicle_restore_car', { storeId: store.id, car: previous ?? {} })
        if (transactionId) await call('delete_transaction', { id: transactionId })
        refresh(queryClient)
      },
    },
  })
}

/** The ОСАГО sheet: its price and end; «Отменить» puts the car's info back. */
export function useOsagoSet() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (args: { store: Store; osago: Osago | null }) => {
      const previous = args.store.property?.car ?? null
      const store = await call<Store>('vehicle_set_osago', { storeId: args.store.id, osago: args.osago })
      return { store, previous }
    },
    onSettled: () => refresh(queryClient),
    meta: {
      error: 'car.failed',
      success: 'vehicleLog.osagoSaved',
      undo: async (data: unknown) => {
        const { store, previous } = data as { store: Store; previous: CarInfo | null }
        await call('vehicle_restore_car', { storeId: store.id, car: previous ?? {} })
        refresh(queryClient)
      },
    },
  })
}

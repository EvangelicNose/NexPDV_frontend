import type { QueryClient } from '@tanstack/react-query'

/**
 * First segment of the operational query keys. Queries and invalidations both use these
 * constants, so invalidating a key that no query uses is a type error instead of a silent no-op.
 * Invalidating a root refreshes every query below it (e.g. all ['orders', ...] lists).
 */
export const queryRoots = {
  orders: 'orders',
  order: 'order',
  ordersBoard: 'orders-board',
  tabs: 'tabs',
  sale: 'sale',
  pixPayments: 'pix-payments',
  cashSessions: 'cash-sessions',
  cashSession: 'cash-session',
  cashRegisters: 'cash-registers',
  stock: 'stock',
  stockMovements: 'stock-movements',
  /** Report overview, shared by the dashboard and the reports page. */
  reportsOverview: 'reports-overview',
} as const

type Root = (typeof queryRoots)[keyof typeof queryRoots]
const r = queryRoots

const orderChanged: Root[] = [r.orders, r.order, r.ordersBoard, r.tabs]
/** What each kind of change makes stale. Over-invalidating is cheap: only mounted queries refetch. */
const effects = {
  /** Order created, advanced or edited, with no money involved. */
  orderChanged,
  /** Sale completed, payment confirmed, Pix attempt changed, cancellation or refund. */
  saleChanged: [...orderChanged, r.sale, r.pixPayments, r.cashSessions, r.cashSession, r.stock, r.stockMovements, r.reportsOverview],
  /** Cash session opened or closed, deposit or withdrawal. */
  cashChanged: [r.cashSessions, r.cashSession, r.cashRegisters, r.reportsOverview],
  /** Stock entry, adjustment or transfer. */
  stockChanged: [r.stock, r.stockMovements, r.reportsOverview],
} satisfies Record<string, Root[]>

export type ChangeKind = keyof typeof effects

export const invalidateAfter = (client: QueryClient, change: ChangeKind) =>
  Promise.all(effects[change].map((root) => client.invalidateQueries({ queryKey: [root] })))

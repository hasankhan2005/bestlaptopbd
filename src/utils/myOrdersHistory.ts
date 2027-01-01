import { CustomerOrder, OrderStatus } from '../types/store';

export const MY_ORDERS_HISTORY_STORAGE_KEY = 'best_laptop_bd_my_orders_v1';
const MY_ORDERS_EVENT = 'blbd-my-orders-updated';
const MAX_LOCAL_MY_ORDERS = 500;

export function getLocalMyOrders(): CustomerOrder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MY_ORDERS_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CustomerOrder =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof (item as CustomerOrder).id === 'string' &&
              typeof (item as CustomerOrder).orderNumber === 'string' &&
              Array.isArray((item as CustomerOrder).items)
          )
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch {
    return [];
  }
}

function writeLocalMyOrders(orders: CustomerOrder[]): void {
  if (typeof window === 'undefined') return;
  try {
    const sorted = [...orders]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, MAX_LOCAL_MY_ORDERS);
    window.localStorage.setItem(MY_ORDERS_HISTORY_STORAGE_KEY, JSON.stringify(sorted));
    window.dispatchEvent(new Event(MY_ORDERS_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function saveLocalMyOrder(order: CustomerOrder): void {
  const existing = getLocalMyOrders();
  const next = [
    order,
    ...existing.filter(
      (o) =>
        o.id !== order.id &&
        o.orderNumber.toUpperCase() !== order.orderNumber.toUpperCase()
    ),
  ];
  writeLocalMyOrders(next);
}

export function updateLocalMyOrderStatus(
  orderNumber: string,
  status: OrderStatus,
  meta?: {
    courierName?: string;
    processedAt?: string;
    deliveredAt?: string;
  }
): void {
  const target = orderNumber.trim().toUpperCase();
  if (!target) return;
  const existing = getLocalMyOrders();
  let changed = false;
  const next = existing.map((o) => {
    if (o.orderNumber.toUpperCase() !== target) return o;
    const nextCourier = meta?.courierName ?? o.courierName;
    const nextProcessed = meta?.processedAt ?? o.processedAt;
    const nextDelivered = meta?.deliveredAt ?? o.deliveredAt;
    if (
      o.status === status &&
      o.courierName === nextCourier &&
      o.processedAt === nextProcessed &&
      o.deliveredAt === nextDelivered
    ) {
      return o;
    }
    changed = true;
    return {
      ...o,
      status,
      ...(nextCourier ? { courierName: nextCourier } : {}),
      ...(nextProcessed ? { processedAt: nextProcessed } : {}),
      ...(nextDelivered ? { deliveredAt: nextDelivered } : {}),
    };
  });
  if (changed) {
    writeLocalMyOrders(next);
  }
}

export function mergeLocalAndCloudMyOrders(
  localOrders: CustomerOrder[],
  cloudOrders: CustomerOrder[]
): CustomerOrder[] {
  const byKey = new Map<string, CustomerOrder>();
  for (const ord of localOrders) {
    byKey.set(ord.id || ord.orderNumber.toUpperCase(), ord);
  }
  for (const ord of cloudOrders) {
    const existingById = byKey.get(ord.id);
    if (existingById) {
      byKey.set(ord.id, ord);
      continue;
    }
    let matchedKey: string | null = null;
    for (const [k, v] of byKey.entries()) {
      if (v.orderNumber.toUpperCase() === ord.orderNumber.toUpperCase()) {
        matchedKey = k;
        break;
      }
    }
    if (matchedKey) {
      byKey.set(matchedKey, ord);
    } else {
      byKey.set(ord.id || ord.orderNumber.toUpperCase(), ord);
    }
  }
  return Array.from(byKey.values()).sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

export function subscribeMyOrdersChange(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onStorage = (e: StorageEvent) => {
    if (e.key === MY_ORDERS_HISTORY_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener(MY_ORDERS_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(MY_ORDERS_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

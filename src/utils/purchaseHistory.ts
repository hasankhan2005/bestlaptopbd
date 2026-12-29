import { Purchase } from '../types/store';

export interface ProductPurchaseHistoryEntry {
  purchaseId: string;
  date: string;
  supplierId?: string;
  supplierName: string;
  supplierPhone?: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
  paymentMethod?: string;
  notes?: string;
}

export function getProductPurchaseHistory(
  productId: string,
  purchases: Purchase[]
): ProductPurchaseHistoryEntry[] {
  const entries: ProductPurchaseHistoryEntry[] = [];

  for (const pur of purchases) {
    if (Array.isArray(pur.items) && pur.items.length > 0) {
      const matchedItems = pur.items.filter((it) => it.productId === productId);
      for (const item of matchedItems) {
        entries.push({
          purchaseId: pur.id,
          date: pur.date,
          supplierId: pur.supplierId,
          supplierName: pur.supplierName,
          supplierPhone: pur.supplierPhone,
          quantity: item.quantity,
          unitCost: item.unitCost,
          lineTotal: item.lineTotal,
          paymentMethod: pur.paymentMethod,
          notes: pur.notes,
        });
      }
    } else if (pur.productId === productId) {
      entries.push({
        purchaseId: pur.id,
        date: pur.date,
        supplierId: pur.supplierId,
        supplierName: pur.supplierName,
        supplierPhone: pur.supplierPhone,
        quantity: pur.quantity,
        unitCost: pur.unitCost,
        lineTotal: pur.totalCost,
        paymentMethod: pur.paymentMethod,
        notes: pur.notes,
      });
    }
  }

  entries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return entries;
}

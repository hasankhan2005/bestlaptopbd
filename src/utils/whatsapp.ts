import { OrderStatus } from '../types/store';

export function normalizeBdWhatsAppDigits(rawPhone?: string): string {
  const digits = (rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('880') && digits.length >= 13) return digits.slice(0, 13);
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
  return digits;
}

export function getOrderStatusLabelBn(status: OrderStatus): string {
  switch (status) {
    case 'Pending':
      return 'Pending (অর্ডার গ্রহণ করা হয়েছে)';
    case 'Processing':
      return 'Processing (প্রসেসিং চলছে)';
    case 'Out for Delivery':
      return 'Out for Delivery (ডেলিভারির পথে আছে)';
    case 'Delivered':
      return 'Delivered (ডেলিভারি সম্পন্ন)';
    case 'Cancelled':
      return 'Cancelled (বাতিল করা হয়েছে)';
  }
}

export function buildOrderWhatsAppMessage(params: {
  shopName: string;
  orderNumber: string;
  customerName: string;
  productSummary: string;
  totalText: string;
  status: OrderStatus;
  courierName?: string;
  trackingUrl?: string;
}): string {
  const lines = [
    `আসসালামু আলাইকুম ${params.customerName},`,
    `${params.shopName} থেকে আপনার অর্ডারের আপডেট:`,
    `• অর্ডার নং: #${params.orderNumber}`,
    `• প্রোডাক্ট: ${params.productSummary}`,
    `• সর্বমোট: ${params.totalText}`,
    `• বর্তমান ধাপ: ${getOrderStatusLabelBn(params.status)}`,
  ];
  if (params.courierName) {
    lines.push(`• কুরিয়ার সার্ভিস: ${params.courierName}`);
  }
  if (params.trackingUrl) {
    lines.push(`• অর্ডার ট্র্যাকিং লিংক: ${params.trackingUrl}`);
  }
  lines.push(`ধন্যবাদ আমাদের সাথে থাকার জন্য!`);
  return lines.join('\n');
}

export function buildOrderWhatsAppUrl(params: {
  customerPhone: string;
  shopName: string;
  orderNumber: string;
  customerName: string;
  productSummary: string;
  totalText: string;
  status: OrderStatus;
  courierName?: string;
  trackingUrl?: string;
}): string {
  const digits = normalizeBdWhatsAppDigits(params.customerPhone);
  const message = buildOrderWhatsAppMessage(params);
  if (!digits) return `https://wa.me/?text=${encodeURIComponent(message)}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

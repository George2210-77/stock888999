export interface SizeDetail {
  size: string;       // e.g., 'S', 'M', 'L', 'XL', 'FreeSize' or custom like 'อก 44'
  dimension?: string; // e.g., '23.5*30', '24*29.5'
  stock: number;
  sku?: string;       // Complete SKU, e.g., 'RWH1XL' (Brand code 'R' + Color code 'WH1' + Size 'XL')
}

export interface ColorVariant {
  color: string;       // Color display name, e.g., 'สีขาว', 'สีดำ'
  colorCode?: string;  // Color/pattern code, e.g., 'WH1', 'BK1'
  sizes: SizeDetail[]; // Dynamic flexible sizes
  imageUrl?: string;   // Image for this color/pattern
}

export interface Product {
  id: string;
  code: string;        // Brand code or product base code, e.g., 'R'
  name: string;        // e.g., เสื้อยืดไหมพรมเกาหลี
  price: number;       // Selling price
  cost: number;        // Cost price (for profit calculation)
  category: string;    // Custom typed category
  description: string;
  variants: ColorVariant[]; // Stock per color and size
  imageUrl: string;
  createdAt: number;
  totalSold: number;
  qrValue?: string; // Custom QR code string/value
}

export interface OrderItem {
  productId: string;
  productName: string;
  productCode: string; // SKU or product base code, e.g., RWH1XL
  color: string;
  size: string;
  dimension?: string;
  sku?: string;
  quantity: number;
  price: number;
}

export type OrderStatus = 'pending' | 'paid' | 'shipped' | 'cancelled';
export type DeliveryProvider = 'EMS' | 'KERRY' | 'FLASH' | 'J&T' | 'NINJAVAN' | 'OTHER';

export interface PaymentSlip {
  imageUrl: string; // Base64 or mock URL
  amount: number;
  transferDateTime: string; // ISO string or human-readable
  verified: boolean;
}

export interface Order {
  id: string; // Order ID (e.g., ORD-1001)
  customerName: string;
  customerSocial: string; // Social account, e.g., FB: Nong Som
  customerPhone: string;
  customerAddress: string;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  discount: number;
  total: number;
  paymentMethod: 'transfer' | 'cod';
  status: OrderStatus;
  paymentSlip?: PaymentSlip;
  deliveryProvider?: DeliveryProvider;
  trackingNumber?: string;
  shippedAt?: number;
  notes?: string;
  createdAt: number;
}

export interface Customer {
  id: string;
  name: string;
  social: string;
  phone: string;
  address: string;
  totalOrders: number;
  totalSpent: number;
  lastOrderAt: number;
  notes?: string;
}

export interface ShopSettings {
  shopName: string;
  promptPayId: string; // Phone number or National ID
  bankName: string; // e.g., กสิกรไทย
  bankAccountNo: string; // e.g., 123-4-56789-0
  bankAccountName: string;
  billTemplate: string; // Custom message template
  shippingFeeDefault: number;
  logoUrl?: string; // Base64 or uploaded URL
  lowStockThreshold?: number; // Minimum stock threshold for alert warnings
}

export interface AuthorizedUser {
  email: string;
  role: 'Admin' | 'Staff';
}

export interface Shop {
  id: string;
  name: string;
  ownerEmail: string;
  authorizedEmails: AuthorizedUser[];
  authorizedEmailStrings?: string[];
  createdAt: number;
}


import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  getDocs, 
  setDoc, 
  doc, 
  writeBatch,
  query,
  limit,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocFromServer
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { Product, Order, Customer, ShopSettings } from './types';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId); /* CRITICAL: The app will break without this line */
export const auth = getAuth(app);

// Proactively test connection to Firestore as required by the Firebase Integration Skill
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log("Firestore connection test passed successfully!");
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration. The Firestore client is offline.");
    } else {
      console.warn("Firestore connection test completed:", error);
    }
  }
}
testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Default shop settings
export const defaultSettings: ShopSettings = {
  shopName: "Chic & Cozy เสื้อผ้าแฟชั่นเกาหลี",
  promptPayId: "0897654321",
  bankName: "ธนาคารกสิกรไทย",
  bankAccountNo: "123-4-56789-0",
  bankAccountName: "นางสาวสมหญิง รักดี",
  billTemplate: "✨ ยอดสรุปคำสั่งซื้อจาก Chic & Cozy ✨\n\n📌 รายการสินค้า:\n{items}\n\n💵 ยอดรวมทั้งหมด: {total} บาท (ค่าส่ง {shipping} บาท)\n\n-----------------------------\n🏦 ช่องทางการชำระเงิน (สแกน PromptPay QR Code หรือโอนบัญชี)\nธนาคาร: {bankName}\nเลขบัญชี: {bankAccountNo}\nชื่อบัญชี: {bankAccountName}\n\nเมื่อโอนแล้ว รบกวนส่งสลิปพร้อมแจ้งชื่อ-ที่อยู่ และเบอร์โทรสำหรับจัดส่งได้เลยนะคะ ขอบคุณมากค่ะ 💕",
  shippingFeeDefault: 40
};


// Seed initial clothing products
const sampleProducts: Product[] = [
  {
    id: "prod-1",
    code: "TS001",
    name: "เสื้อยืดคอตตอนนิ่ม Oversize ลายมินิมอล",
    price: 250,
    cost: 110,
    category: "เสื้อยืด (T-Shirt)",
    description: "เสื้อยืดผ้า Cotton 100% เกรดพรีเมียม สกรีนลายมินิมอล ทรง Oversize ใส่สบาย ซับเหงื่อได้ดี ไม่ย้วย",
    imageUrl: "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=500&auto=format&fit=crop&q=60",
    createdAt: Date.now() - 30 * 86400000,
    totalSold: 42,
    variants: [
      { 
        color: "สีขาว (White)", 
        colorCode: "WH1", 
        sizes: [
          { size: "S", stock: 15, dimension: "36*26", sku: "TSWH1S" },
          { size: "M", stock: 20, dimension: "38*27", sku: "TSWH1M" },
          { size: "L", stock: 25, dimension: "40*28", sku: "TSWH1L" },
          { size: "XL", stock: 10, dimension: "42*29", sku: "TSWH1XL" }
        ]
      },
      { 
        color: "สีดำ (Black)", 
        colorCode: "BK1", 
        sizes: [
          { size: "S", stock: 10, dimension: "36*26", sku: "TSBK1S" },
          { size: "M", stock: 15, dimension: "38*27", sku: "TSBK1M" },
          { size: "L", stock: 12, dimension: "40*28", sku: "TSBK1L" },
          { size: "XL", stock: 8, dimension: "42*29", sku: "TSBK1XL" }
        ]
      },
      { 
        color: "สีครีม (Beige)", 
        colorCode: "BG1", 
        sizes: [
          { size: "S", stock: 8, dimension: "36*26", sku: "TSBG1S" },
          { size: "M", stock: 12, dimension: "38*27", sku: "TSBG1M" },
          { size: "L", stock: 15, dimension: "40*28", sku: "TSBG1L" },
          { size: "XL", stock: 5, dimension: "42*29", sku: "TSBG1XL" }
        ]
      }
    ]
  },
  {
    id: "prod-2",
    code: "DR",
    name: "เดรสยาวชีฟองพริ้ว ลายดอกไม้สไตล์วินเทจเกาหลี",
    price: 490,
    cost: 230,
    category: "เดรส (Dress)",
    description: "เดรสชีฟองเนื้อละเอียด ลายดอกไม้สไตล์หวานละมุน มีซับในทั้งตัว เอวสม็อคยืดหยุ่น ทรงพริ้วใส่แล้วผอมเพรียวสุดๆ",
    imageUrl: "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=500&auto=format&fit=crop&q=60",
    createdAt: Date.now() - 25 * 86400000,
    totalSold: 28,
    variants: [
      { 
        color: "ชมพูพาสเทล (Soft Pink)", 
        colorCode: "PK1", 
        sizes: [
          { size: "S", stock: 5, dimension: "32*40", sku: "DRPK1S" },
          { size: "M", stock: 8, dimension: "34*41", sku: "DRPK1M" },
          { size: "L", stock: 6, dimension: "36*42", sku: "DRPK1L" }
        ]
      },
      { 
        color: "ฟ้าคราม (Ocean Blue)", 
        colorCode: "BL1", 
        sizes: [
          { size: "S", stock: 4, dimension: "32*40", sku: "DRBL1S" },
          { size: "M", stock: 6, dimension: "34*41", sku: "DRBL1M" },
          { size: "L", stock: 5, dimension: "36*42", sku: "DRBL1L" }
        ]
      }
    ]
  },
  {
    id: "prod-3",
    code: "PT",
    name: "กางเกงยีนส์เอวสูงทรงกระบอกตรงสไตล์ญี่ปุ่น",
    price: 390,
    cost: 170,
    category: "กางเกง (Pants)",
    description: "กางเกงยีนส์ฟอกนิ่ม เอวสูงปรี๊ดปิดสะดือ ทรงกระบอกตรงคลาสสิก พลางหุ่นและขาเรียวยาว แมทช์ได้ทุกลุค",
    imageUrl: "https://images.unsplash.com/photo-1541099649105-f69ad21f3246?w=500&auto=format&fit=crop&q=60",
    createdAt: Date.now() - 20 * 86400000,
    totalSold: 35,
    variants: [
      { 
        color: "ยีนส์อ่อน (Light Blue)", 
        colorCode: "LB1", 
        sizes: [
          { size: "S", stock: 12, dimension: "26*38", sku: "PTLB1S" },
          { size: "M", stock: 15, dimension: "28*39", sku: "PTLB1M" },
          { size: "L", stock: 10, dimension: "30*40", sku: "PTLB1L" },
          { size: "XL", stock: 4, dimension: "32*41", sku: "PTLB1XL" }
        ]
      },
      { 
        color: "ยีนส์เข้ม (Dark Blue)", 
        colorCode: "DB1", 
        sizes: [
          { size: "S", stock: 8, dimension: "26*38", sku: "PTDB1S" },
          { size: "M", stock: 12, dimension: "28*39", sku: "PTDB1M" },
          { size: "L", stock: 14, dimension: "30*40", sku: "PTDB1L" },
          { size: "XL", stock: 6, dimension: "32*41", sku: "PTDB1XL" }
        ]
      }
    ]
  },
  {
    id: "prod-4",
    code: "CD",
    name: "คาร์ดิแกนกระดุมมุก ไหมพรมถักเนื้อหนาพิเศษ",
    price: 350,
    cost: 160,
    category: "เสื้อคลุม (Cardigan)",
    description: "เสื้อคาร์ดิแกนไหมพรมถักลายนูน แต่งกระดุมมุกเม็ดใหญ่เรียบหรู เนื้อนุ่มไม่คัน กันหนาวในห้องแอร์กำลังดี",
    imageUrl: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=500&auto=format&fit=crop&q=60",
    createdAt: Date.now() - 15 * 86400000,
    totalSold: 19,
    variants: [
      { 
        color: "สีครีมนม (Cream Milk)", 
        colorCode: "CR1", 
        sizes: [
          { size: "FreeSize", stock: 18, dimension: "42*25", sku: "CDCR1F" }
        ]
      },
      { 
        color: "สีเขียวใบเตย (Mint Green)", 
        colorCode: "GN1", 
        sizes: [
          { size: "FreeSize", stock: 12, dimension: "42*25", sku: "CDGN1F" }
        ]
      },
      { 
        color: "สีเหลืองมัสตาร์ด (Mustard)", 
        colorCode: "YL1", 
        sizes: [
          { size: "FreeSize", stock: 3, dimension: "42*25", sku: "CDYL1F" }
        ]
      }
    ]
  },
  {
    id: "prod-5",
    code: "JK",
    name: "เสื้อแจ็คเก็ตสูท Blazer ทรงเกาหลีแบบไม่เป็นทางการ",
    price: 550,
    cost: 260,
    category: "เสื้อสูท/แจ็คเก็ต (Outer)",
    description: "เสื้อเบลเซอร์ผ้าโพลีผสมเนื้อดี มีซับในทั้งตัว แขนยาวพับโชว์ลายทางสกรีนเท่ๆ เหมาะสำหรับใส่วันทำงานหรือลุคลำลองชิคๆ",
    imageUrl: "https://images.unsplash.com/photo-1485968579580-b6d095142e6e?w=500&auto=format&fit=crop&q=60",
    createdAt: Date.now() - 10 * 86400000,
    totalSold: 12,
    variants: [
      { 
        color: "สีชาไทย (Cha-Thai Brown)", 
        colorCode: "BR1", 
        sizes: [
          { size: "S", stock: 4, dimension: "38*28", sku: "JKBR1S" },
          { size: "M", stock: 5, dimension: "40*29", sku: "JKBR1M" },
          { size: "L", stock: 4, dimension: "42*30", sku: "JKBR1L" }
        ]
      },
      { 
        color: "สีดำคลาสสิก (Classic Black)", 
        colorCode: "BK1", 
        sizes: [
          { size: "S", stock: 6, dimension: "38*28", sku: "JKBK1S" },
          { size: "M", stock: 8, dimension: "40*29", sku: "JKBK1M" },
          { size: "L", stock: 5, dimension: "42*30", sku: "JKBK1L" }
        ]
      }
    ]
  }
];

// Sample orders
const sampleOrders: Order[] = [
  {
    id: "ORD-1005",
    customerName: "คุณ นลินี ใจดี",
    customerSocial: "FB: Nalinee Jaidee",
    customerPhone: "0812345678",
    customerAddress: "99/1 หมู่ 3 ถ.วิภาวดีรังสิต แขวงตลาดบางเขน เขตหลักสี่ กรุงเทพมหานคร 10210",
    items: [
      {
        productId: "prod-1",
        productName: "เสื้อยืดคอตตอนนิ่ม Oversize ลายมินิมอล",
        productCode: "TS001",
        color: "สีขาว (White)",
        size: "M",
        quantity: 2,
        price: 250
      },
      {
        productId: "prod-4",
        productName: "คาร์ดิแกนกระดุมมุก ไหมพรมถักเนื้อหนาพิเศษ",
        productCode: "CD004",
        color: "สีครีมนม (Cream Milk)",
        size: "FreeSize",
        quantity: 1,
        price: 350
      }
    ],
    subtotal: 850,
    shippingFee: 40,
    discount: 50,
    total: 840,
    paymentMethod: "transfer",
    status: "shipped",
    paymentSlip: {
      imageUrl: "https://placehold.co/400x600/e2e8f0/475569?text=Slip+Verification+Success",
      amount: 840,
      transferDateTime: "2026-07-07T14:32:00.000Z",
      verified: true
    },
    deliveryProvider: "FLASH",
    trackingNumber: "TH014275896324B",
    shippedAt: Date.now() - 1 * 86400000,
    createdAt: Date.now() - 1 * 86400000 - 3 * 3600000,
    notes: "จัดส่งรอบบ่ายได้เลยค่ะ"
  },
  {
    id: "ORD-1004",
    customerName: "คุณ นฤมล แก้วตา",
    customerSocial: "IG: naru_moll",
    customerPhone: "0898765432",
    customerAddress: "456 ซอยสุขุมวิท 23 แขวงคลองเตยเหนือ เขตวัฒนา กรุงเทพฯ 10110",
    items: [
      {
        productId: "prod-2",
        productName: "เดรสยาวชีฟองพริ้ว ลายดอกไม้สไตล์วินเทจเกาหลี",
        productCode: "DR002",
        color: "ชมพูพาสเทล (Soft Pink)",
        size: "S",
        quantity: 1,
        price: 490
      }
    ],
    subtotal: 490,
    shippingFee: 40,
    discount: 0,
    total: 530,
    paymentMethod: "transfer",
    status: "paid",
    paymentSlip: {
      imageUrl: "https://placehold.co/400x600/e2e8f0/475569?text=K-Bank+Transfer+530B",
      amount: 530,
      transferDateTime: "2026-07-08T09:15:00.000Z",
      verified: true
    },
    createdAt: Date.now() - 4 * 3600000,
    notes: "แพ็คกันกระแทกดีๆ ด้วยนะคะ"
  },
  {
    id: "ORD-1003",
    customerName: "คุณ กฤษดา พาเพลิน",
    customerSocial: "FB: Kritsada Phaploen",
    customerPhone: "0855551234",
    customerAddress: "12/3 ถ.ห้วยแก้ว ต.สุเทพ อ.เมือง เชียงใหม่ 50200",
    items: [
      {
        productId: "prod-3",
        productName: "กางเกงยีนส์เอวสูงทรงกระบอกตรงสไตล์ญี่ปุ่น",
        productCode: "PT003",
        color: "ยีนส์เข้ม (Dark Blue)",
        size: "L",
        quantity: 1,
        price: 390
      }
    ],
    subtotal: 390,
    shippingFee: 40,
    discount: 0,
    total: 430,
    paymentMethod: "transfer",
    status: "pending",
    createdAt: Date.now() - 10 * 3600000,
    notes: "รอบิลสรุปส่งให้เพื่อนทางแชท"
  },
  {
    id: "ORD-1002",
    customerName: "คุณ พัชราภรณ์ แฟชั่นนิสต้า",
    customerSocial: "FB: Patchara Fashion",
    customerPhone: "0822233445",
    customerAddress: "789 หมู่ 5 ต.ศิลา อ.เมือง ขอนแก่น 40000",
    items: [
      {
        productId: "prod-5",
        productName: "เสื้อแจ็คเก็ตสูท Blazer ทรงเกาหลีแบบไม่เป็นทางการ",
        productCode: "JK005",
        color: "สีชาไทย (Cha-Thai Brown)",
        size: "M",
        quantity: 1,
        price: 550
      },
      {
        productId: "prod-1",
        productName: "เสื้อยืดคอตตอนนิ่ม Oversize ลายมินิมอล",
        productCode: "TS001",
        color: "สีครีม (Beige)",
        size: "L",
        quantity: 1,
        price: 250
      }
    ],
    subtotal: 800,
    shippingFee: 0,
    discount: 50,
    total: 750,
    paymentMethod: "transfer",
    status: "cancelled",
    createdAt: Date.now() - 2 * 86400000,
    notes: "ขอยกเลิกเนื่องจากเปลี่ยนไซส์ผิดรุ่นและไม่ได้สั่งใหม่"
  }
];

// Sample customers derived from orders
const sampleCustomers: Customer[] = [
  {
    id: "cust-1",
    name: "คุณ นลินี ใจดี",
    social: "FB: Nalinee Jaidee",
    phone: "0812345678",
    address: "99/1 หมู่ 3 ถ.วิภาวดีรังสิต แขวงตลาดบางเขน เขตหลักสี่ กรุงเทพมหานคร 10210",
    totalOrders: 2,
    totalSpent: 1680,
    lastOrderAt: Date.now() - 1 * 86400000,
    notes: "ลูกค้าประจำ สั่งบ่อย ชอบงานคาร์ดิแกน"
  },
  {
    id: "cust-2",
    name: "คุณ นฤมล แก้วตา",
    social: "IG: naru_moll",
    phone: "0898765432",
    address: "456 ซอยสุขุมวิท 23 แขวงคลองเตยเหนือ เขตวัฒนา กรุงเทพฯ 10110",
    totalOrders: 1,
    totalSpent: 530,
    lastOrderAt: Date.now() - 4 * 3600000,
    notes: "ลูกค้าจาก IG คุยน่ารัก ตอบเร็ว"
  },
  {
    id: "cust-3",
    name: "คุณ กฤษดา พาเพลิน",
    social: "FB: Kritsada Phaploen",
    phone: "0855551234",
    address: "12/3 ถ.ห้วยแก้ว ต.สุเทพ อ.เมือง เชียงใหม่ 50200",
    totalOrders: 1,
    totalSpent: 430,
    lastOrderAt: Date.now() - 10 * 3600000
  }
];

/**
 * Seed initial mock data into a specific shop's subcollections if empty
 */
export async function seedInitialDataForShop(shopId: string, customShopName?: string) {
  try {
    console.log(`Seeding initial data for shop ${shopId}...`);

    // 1. Seed Shop Settings
    const shopSettingsRef = doc(db, 'shops', shopId, 'settings', 'shop_settings');
    await setDoc(shopSettingsRef, {
      ...defaultSettings,
      shopName: customShopName || "Chic & Cozy เสื้อผ้าแฟชั่นเกาหลี"
    });

    // 2. Seed Sample Products
    for (const prod of sampleProducts) {
      await setDoc(doc(db, 'shops', shopId, 'products', prod.id), prod);
    }

    // 3. Seed Sample Orders
    for (const order of sampleOrders) {
      await setDoc(doc(db, 'shops', shopId, 'orders', order.id), order);
    }

    // 4. Seed Sample Customers
    for (const cust of sampleCustomers) {
      await setDoc(doc(db, 'shops', shopId, 'customers', cust.id), cust);
    }

    console.log(`Seeding complete for shop: ${shopId}`);
  } catch (error) {
    console.error(`Error seeding data for shop ${shopId}:`, error);
  }
}


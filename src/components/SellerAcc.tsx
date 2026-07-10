import React, { useState, useEffect, useRef } from 'react';
import { 
  collection, 
  onSnapshot, 
  doc, 
  getDoc,
  setDoc,
  writeBatch,
  query,
  orderBy,
  limit
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Product, Order, OrderItem, ShopSettings, ColorVariant, AuthorizedUser } from '../types';
import { useShop } from '../context/ShopContext';
import { getProductDisplayImage } from './OrderCreator';
import jsQR from 'jsqr';
import { 
  MessageSquare, 
  Send, 
  User, 
  Users, 
  Radio, 
  Search, 
  PlusCircle, 
  Trash2, 
  Check, 
  X, 
  QrCode, 
  Copy, 
  ShoppingBag, 
  CheckCircle, 
  AlertTriangle, 
  AlertCircle,
  Clock,
  Sparkles,
  Lock,
  ArrowRight,
  MessageCircle,
  TrendingUp,
  Briefcase
} from 'lucide-react';

export interface Reservation {
  id: string;
  customerName: string;
  customerSocial: string;
  productId: string;
  productName: string;
  productCode: string;
  color: string;
  size: string;
  quantity: number;
  price: number;
  createdByEmail: string;
  createdByDisplayName: string;
  status: 'holding' | 'completed' | 'cancelled';
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  text: string;
  senderEmail: string;
  senderName: string;
  recipientEmail: string; // 'all' or specific teammate email
  createdAt: number;
}

export default function SellerAcc() {
  const { user, shop, shopId, role, getShopCollection, getShopDoc } = useShop();
  
  // App-wide collections
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  
  // Reservation Form states
  const [customerName, setCustomerName] = useState('');
  const [customerSocial, setCustomerSocial] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [currentProductId, setCurrentProductId] = useState('');
  const [currentColor, setCurrentColor] = useState('');
  const [currentSize, setCurrentSize] = useState('');
  const [currentQty, setCurrentQty] = useState(1);
  const [submittingRes, setSubmittingRes] = useState(false);

  // Chat panel states
  const [chatTab, setChatTab] = useState<'group' | 'private'>('group');
  const [selectedTeammateEmail, setSelectedTeammateEmail] = useState('');
  const [newMessageText, setNewMessageText] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Modal / Bill success state
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // QR Scan states
  const [qrScanStatus, setQrScanStatus] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle');
  const [qrScanMessage, setQrScanMessage] = useState('');

  // Custom confirmation modal state
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    type: 'cancel' | 'close_deal';
    reservation: Reservation | null;
  }>({
    isOpen: false,
    type: 'cancel',
    reservation: null,
  });

  // 1. Get products, settings, reservations and chat messages live
  useEffect(() => {
    if (!shopId) return;

    // Listen to Products
    const unsubProd = onSnapshot(getShopCollection('products'), (snapshot) => {
      const prods: Product[] = [];
      snapshot.forEach((doc) => {
        prods.push({ id: doc.id, ...(doc.data() as any) } as Product);
      });
      setProducts(prods);
      
      // Auto-set default product if not set
      if (prods.length > 0 && !currentProductId) {
        const first = prods[0];
        setCurrentProductId(first.id);
        if (first.variants[0]) {
          setCurrentColor(first.variants[0].color);
          const sizes = first.variants[0].sizes || [];
          const availSize = sizes.find(s => s.stock > 0) || sizes[0];
          setCurrentSize(availSize ? availSize.size : '');
        }
      }
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'products');
    });

    // Listen to Settings
    const unsubSettings = onSnapshot(getShopDoc('settings', 'shop_settings'), (docSnap) => {
      if (docSnap.exists()) {
        setSettings(docSnap.data() as ShopSettings);
      }
    });

    // Listen to Reservations
    const unsubReservations = onSnapshot(
      query(getShopCollection('reservations'), orderBy('createdAt', 'desc')), 
      (snapshot) => {
        const resList: Reservation[] = [];
        snapshot.forEach((doc) => {
          resList.push({ id: doc.id, ...(doc.data() as any) } as Reservation);
        });
        setReservations(resList);
      },
      (err) => {
        console.error("Error fetching reservations:", err);
      }
    );

    // Listen to Messages (limit to 150 messages for performance and speed)
    const unsubMessages = onSnapshot(
      query(getShopCollection('messages'), orderBy('createdAt', 'desc'), limit(150)),
      (snapshot) => {
        const msgList: ChatMessage[] = [];
        snapshot.forEach((doc) => {
          msgList.push({ id: doc.id, ...(doc.data() as any) } as ChatMessage);
        });
        // Sort chronologically for the display
        setChatMessages(msgList.reverse());
      },
      (err) => {
        console.error("Error fetching messages:", err);
      }
    );

    return () => {
      unsubProd();
      unsubSettings();
      unsubReservations();
      unsubMessages();
    };
  }, [shopId]);

  // Scroll to bottom of chat when messages update or tab changes
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatTab, selectedTeammateEmail]);

  // Teammates lookup list
  const getTeammates = () => {
    if (!shop) return [];
    const members: { email: string; name: string; role: string }[] = [];
    
    // Add owner
    if (shop.ownerEmail.toLowerCase() !== user?.email?.toLowerCase()) {
      members.push({
        email: shop.ownerEmail.toLowerCase(),
        name: `เจ้าของร้าน (${shop.ownerEmail.split('@')[0]})`,
        role: 'Owner'
      });
    }

    // Add employees
    (shop.authorizedEmails || []).forEach(m => {
      if (m.email.toLowerCase() !== user?.email?.toLowerCase()) {
        members.push({
          email: m.email.toLowerCase(),
          name: `${m.role === 'Admin' ? 'แอดมิน' : 'พนักงาน'} (${m.email.split('@')[0]})`,
          role: m.role
        });
      }
    });

    return members;
  };

  const teammates = getTeammates();

  // Auto-select first teammate for private chat if empty
  useEffect(() => {
    if (teammates.length > 0 && !selectedTeammateEmail) {
      setSelectedTeammateEmail(teammates[0].email);
    }
  }, [teammates]);

  // Product Selection Handlers
  const handleProductChange = (id: string) => {
    setCurrentProductId(id);
    const prod = products.find(p => p.id === id);
    if (prod && prod.variants.length > 0) {
      const firstVariant = prod.variants[0];
      setCurrentColor(firstVariant.color);
      const sizesList = firstVariant.sizes || [];
      const firstSizeObj = sizesList.find(s => s.stock > 0) || sizesList[0];
      setCurrentSize(firstSizeObj ? firstSizeObj.size : '');
    } else {
      setCurrentColor('');
      setCurrentSize('');
    }
  };

  const handleColorChange = (color: string) => {
    setCurrentColor(color);
    const prod = products.find(p => p.id === currentProductId);
    if (prod) {
      const variant = prod.variants.find(v => v.color === color);
      if (variant) {
        const sizesList = variant.sizes || [];
        const firstSizeObj = sizesList.find(s => s.stock > 0) || sizesList[0];
        setCurrentSize(firstSizeObj ? firstSizeObj.size : '');
      }
    }
  };

  const checkCurrentStock = () => {
    const prod = products.find(p => p.id === currentProductId);
    if (!prod) return 0;
    const variant = prod.variants.find(v => v.color === currentColor);
    if (!variant) return 0;
    const sizeObj = (variant.sizes || []).find(s => s.size === currentSize);
    return sizeObj ? sizeObj.stock : 0;
  };

  const currentAvailableStock = checkCurrentStock();
  const currentProdObj = products.find(p => p.id === currentProductId);

  // Filter products by search text
  const filteredProducts = products.filter(p => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  });

  // Create Reservation
  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProductId || !currentColor || !currentSize) {
      alert("⚠️ กรุณาเลือกสินค้า สี และไซส์ให้ครบถ้วน");
      return;
    }
    if (!customerName.trim()) {
      alert("⚠️ กรุณากรอกชื่อลูกค้า");
      return;
    }
    if (currentAvailableStock < currentQty) {
      alert(`⚠️ ขออภัย สินค้าตัวนี้เหลือสต็อกเพียง ${currentAvailableStock} ชิ้น ไม่พอสำหรับการจอง`);
      return;
    }

    setSubmittingRes(true);
    const reservationId = `RES-${Math.floor(100000 + Math.random() * 900000)}`;
    const prod = products.find(p => p.id === currentProductId)!;
    const variant = prod.variants.find(v => v.color === currentColor)!;
    const sizeObj = variant.sizes.find(s => s.size === currentSize)!;
    const resolvedSku = sizeObj.sku || `${prod.code}${variant.colorCode || ''}${currentSize}`;

    const newRes: Reservation = {
      id: reservationId,
      customerName: customerName.trim(),
      customerSocial: customerSocial.trim() || 'แชท Facebook',
      productId: currentProductId,
      productName: prod.name,
      productCode: resolvedSku,
      color: currentColor,
      size: currentSize,
      quantity: currentQty,
      price: prod.price,
      createdByEmail: user?.email || '',
      createdByDisplayName: user?.displayName || user?.email?.split('@')[0] || 'พนักงาน',
      status: 'holding',
      createdAt: Date.now()
    };

    try {
      const batch = writeBatch(db);

      // 1. Create reservation document
      batch.set(getShopDoc('reservations', reservationId), newRes);

      // 2. Decrement product stock
      const updatedVariants = prod.variants.map(v => {
        if (v.color === currentColor) {
          const updatedSizes = v.sizes.map(s => {
            if (s.size === currentSize) {
              return { ...s, stock: Math.max(0, s.stock - currentQty) };
            }
            return s;
          });
          return { ...v, sizes: updatedSizes };
        }
        return v;
      });

      batch.update(getShopDoc('products', currentProductId), { variants: updatedVariants });
      await batch.commit();

      // Reset Form
      setCustomerName('');
      setCustomerSocial('');
      setCurrentQty(1);
      alert("✅ ล็อคสต็อกสินค้าและสร้างรายการจองสำเร็จ!");
    } catch (err) {
      console.error("Error creating reservation:", err);
      alert("เกิดข้อผิดพลาดในการทำรายการจอง");
    } finally {
      setSubmittingRes(false);
    }
  };

  const handleQRScanUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setQrScanStatus('scanning');
    setQrScanMessage('กำลังวิเคราะห์รูปภาพเพื่อสแกน QR Code...');

    try {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new window.Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              setQrScanStatus('error');
              setQrScanMessage('ไม่สามารถสร้าง canvas context ได้');
              return;
            }

            ctx.drawImage(img, 0, 0);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

            const code = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: "dontInvert",
            });

            if (code) {
              const scannedValue = code.data;
              setProductSearch(scannedValue);
              setQrScanStatus('success');
              setQrScanMessage(`สแกนสำเร็จพบรหัส: ${scannedValue}`);
              
              setTimeout(() => {
                setQrScanStatus('idle');
                setQrScanMessage('');
              }, 4000);
            } else {
              setQrScanStatus('error');
              setQrScanMessage('ไม่พบ QR Code ในรูปภาพ กรุณาตรวจสอบว่าภาพสว่างและเห็นรูป QR ชัดเจน');
            }
          } catch (err) {
            console.error("Scanning process error:", err);
            setQrScanStatus('error');
            setQrScanMessage('เกิดข้อผิดพลาดในการวิเคราะห์พิกเซลรูปภาพ');
          }
        };
        img.onerror = () => {
          setQrScanStatus('error');
          setQrScanMessage('โหลดรูปภาพไม่สำเร็จ');
        };
        img.src = event.target?.result as string;
      };
      reader.onerror = () => {
        setQrScanStatus('error');
        setQrScanMessage('อ่านไฟล์ไม่สำเร็จ');
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error(err);
      setQrScanStatus('error');
      setQrScanMessage('เกิดข้อผิดพลาดในการโหลดไฟล์สแกน');
    }

    e.target.value = '';
  };

  // Cancel Reservation (Release stock) - Confirmed
  const handleCancelReservationConfirmed = async (res: Reservation) => {
    try {
      const prodRef = getShopDoc('products', res.productId);
      const prodSnap = await getDoc(prodRef);
      
      if (!prodSnap.exists()) {
        alert("❌ ไม่พบข้อมูลสินค้านี้ในคลัง ระบบไม่สามารถเพิ่มสต็อกกลับคืนได้");
        return;
      }

      const prodData = prodSnap.data() as Product;
      const batch = writeBatch(db);

      // 1. Update reservation status to cancelled
      batch.update(getShopDoc('reservations', res.id), { status: 'cancelled' });

      // 2. Restore stock
      const updatedVariants = prodData.variants.map(v => {
        if (v.color === res.color) {
          const updatedSizes = (v.sizes || []).map(s => {
            if (s.size === res.size) {
              return { ...s, stock: s.stock + res.quantity };
            }
            return s;
          });
          return { ...v, sizes: updatedSizes };
        }
        return v;
      });

      batch.update(prodRef, { variants: updatedVariants });
      await batch.commit();

      alert("🗑️ ยกเลิกการจองและดึงสต็อกกลับเข้าคลังสำเร็จ!");
    } catch (err) {
      console.error("Error cancelling reservation:", err);
      alert("เกิดข้อผิดพลาดในการยกเลิกการจอง");
    } finally {
      setConfirmModal({ isOpen: false, type: 'cancel', reservation: null });
    }
  };

  const handleCancelReservation = (res: Reservation) => {
    setConfirmModal({
      isOpen: true,
      type: 'cancel',
      reservation: res
    });
  };

  // Close Deal: Convert Reservation to Order - Confirmed
  const handleCloseDealConfirmed = async (res: Reservation) => {
    const shippingFee = settings?.shippingFeeDefault !== undefined ? settings.shippingFeeDefault : 40;
    const subtotal = res.price * res.quantity;
    const total = subtotal + shippingFee;

    const orderId = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder: Order = {
      id: orderId,
      customerName: res.customerName,
      customerSocial: res.customerSocial,
      customerPhone: '-',
      customerAddress: '-',
      items: [{
        productId: res.productId,
        productName: res.productName,
        productCode: res.productCode,
        color: res.color,
        size: res.size,
        quantity: res.quantity,
        price: res.price
      }],
      subtotal,
      shippingFee,
      discount: 0,
      total,
      paymentMethod: 'transfer',
      status: 'pending',
      createdAt: Date.now(),
      notes: `[ปิดการขายจากระบบจองพนักงาน: ${res.createdByDisplayName}]`
    };

    try {
      const batch = writeBatch(db);

      // 1. Create order document
      batch.set(getShopDoc('orders', orderId), newOrder);

      // 2. Mark reservation as completed (Notice: We do NOT decrement product stock here, because we already decremented when reserving)
      batch.update(getShopDoc('reservations', res.id), { status: 'completed' });

      await batch.commit();

      setCreatedOrder(newOrder);
      setIsSuccessModalOpen(true);
    } catch (err) {
      console.error("Error closing deal:", err);
      alert("เกิดข้อผิดพลาดในการบันทึกคำสั่งซื้อ");
    } finally {
      setConfirmModal({ isOpen: false, type: 'close_deal', reservation: null });
    }
  };

  const handleCloseDeal = (res: Reservation) => {
    setConfirmModal({
      isOpen: true,
      type: 'close_deal',
      reservation: res
    });
  };

  // Send Chat Message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newMessageText.trim();
    if (!text) return;

    setSendingMessage(true);
    const messageId = `MSG-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    
    const newMsg: ChatMessage = {
      id: messageId,
      text,
      senderEmail: user?.email || '',
      senderName: user?.displayName || user?.email?.split('@')[0] || 'ทีมงาน',
      recipientEmail: chatTab === 'group' ? 'all' : selectedTeammateEmail,
      createdAt: Date.now()
    };

    try {
      await setDoc(getShopDoc('messages', messageId), newMsg);
      setNewMessageText('');
    } catch (err) {
      console.error("Error sending message:", err);
      alert("ไม่สามารถส่งข้อความได้");
    } finally {
      setSendingMessage(false);
    }
  };

  // Copy Bill Text Generator
  const generateBillText = (order: Order) => {
    if (!settings) return "";
    let template = settings.billTemplate || "✨ ยอดสรุปคำสั่งซื้อ ✨\n\n📌 รายการสินค้า:\n{items}\n\n💵 ยอดรวมทั้งหมด: {total} บาท";
    
    const itemsText = order.items.map(it => 
      `- ${it.productName} (สี${it.color} / ไซส์ ${it.size}) x${it.quantity} ชิ้น (฿${it.price})`
    ).join('\n');

    template = template.replace('{items}', itemsText);
    template = template.replace('{total}', order.total.toString());
    template = template.replace('{shipping}', order.shippingFee.toString());
    template = template.replace('{bankName}', settings.bankName || '-');
    template = template.replace('{bankAccountNo}', settings.bankAccountNo || '-');
    template = template.replace('{bankAccountName}', settings.bankAccountName || '-');
    
    return template;
  };

  const handleCopyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getPromptPayQrUrl = (amount: number) => {
    if (!settings?.promptPayId) return "";
    return `https://promptpay.io/${settings.promptPayId}/${amount}.png`;
  };

  const formatTHB = (num: number) => {
    return new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0 }).format(num);
  };

  // Filter messages for direct chat
  const filteredMessages = chatMessages.filter(msg => {
    if (chatTab === 'group') {
      return msg.recipientEmail === 'all';
    } else {
      // Private messages: either (sender is me AND recipient is selected) OR (sender is selected AND recipient is me)
      const isMeSender = msg.senderEmail.toLowerCase() === user?.email?.toLowerCase();
      const isMeRecipient = msg.recipientEmail.toLowerCase() === user?.email?.toLowerCase();
      const isTeammateSender = msg.senderEmail.toLowerCase() === selectedTeammateEmail.toLowerCase();
      const isTeammateRecipient = msg.recipientEmail.toLowerCase() === selectedTeammateEmail.toLowerCase();

      return (isMeSender && isTeammateRecipient) || (isTeammateSender && isMeRecipient);
    }
  });

  return (
    <div className="space-y-6" id="seller-acc-workspace">
      {/* Feature Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Briefcase className="w-6 h-6 text-indigo-600 animate-pulse" />
            ระบบผู้ช่วยผู้ขายทีมแชท (Seller Acc & Team Hub)
          </h2>
          <p className="text-sm text-gray-500">ระบบจองล็อคสต็อกเรียลไทม์ และพื้นที่แชทประสานงานขายของร้านเสื้อผ้าพรีเมียม</p>
        </div>
        
        {/* Pulsing Active Count badge */}
        <div className="flex items-center gap-2 bg-rose-50 border border-rose-100 text-rose-700 font-extrabold text-xs px-3 py-1.5 rounded-full shadow-3xs">
          <span className="w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping shrink-0" />
          <span>กำลังเสนอขายอยู่: {reservations.filter(r => r.status === 'holding').length} รายการ</span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN: HOLD STOCK & LIVE RESERVATION FEED */}
        <div className="xl:col-span-8 space-y-6">
          
          {/* Reservation Form Card */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-indigo-500" />
              1. ล็อคสต็อกสินค้าเสนอขายชั่วคราว (Reserve Goods)
            </h3>
            
            {products.length === 0 ? (
              <div className="p-6 text-center text-gray-400 text-xs border border-dashed rounded-xl">
                ไม่มีแบบสินค้าในระบบ กรุณาเพิ่มข้อมูลสต็อกในหน้าร้านค้าก่อนเริ่มจอง
              </div>
            ) : (
              <form onSubmit={handleCreateReservation} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ชื่อลูกค้า (ตัวจริงหรือชื่อส่งของ) *</label>
                    <input 
                      type="text" 
                      required
                      placeholder="เช่น คุณสายไหม รวยทรัพย์"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ชื่อลูกค้าหน้าแชท (Social Handle ID)</label>
                    <input 
                      type="text" 
                      placeholder="เช่น FB: Saimai_Lovely"
                      value={customerSocial}
                      onChange={(e) => setCustomerSocial(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-mono font-semibold"
                    />
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input 
                        type="text"
                        placeholder="พิมพ์รหัสสินค้า/ชื่อรุ่นเสื้อผ้า เพื่อสกัดรายชื่ออย่างรวดเร็ว หรือสแกน QR..."
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-xs pl-9 pr-4 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-medium"
                      />
                    </div>

                    {/* QR Code Scanner Upload Button */}
                    <label className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-3.5 py-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5 shadow-3xs transition-all text-xs cursor-pointer shrink-0" title="อัปโหลดรูปภาพที่มี QR Code สินค้าเพื่อค้นหาด่วน">
                      <QrCode className="w-4 h-4 text-indigo-600" />
                      <span>สแกนรูปภาพ QR</span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={handleQRScanUpload} 
                      />
                    </label>
                  </div>

                  {/* QR Scanning Status Notification Banner */}
                  {qrScanStatus !== 'idle' && (
                    <div className={`relative flex items-center gap-3 p-3 text-xs rounded-xl border ${
                      qrScanStatus === 'scanning' ? 'bg-indigo-50 text-indigo-800 border-indigo-100' :
                      qrScanStatus === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-100 animate-pulse' :
                      'bg-rose-50 text-rose-800 border-rose-100'
                    }`}>
                      <div className="relative flex h-2 w-2 shrink-0">
                        <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${qrScanStatus === 'scanning' ? 'bg-indigo-400' : qrScanStatus === 'success' ? 'bg-emerald-400' : 'bg-rose-400'}`}></span>
                        <span className={`relative inline-flex rounded-full h-2 w-2 ${qrScanStatus === 'scanning' ? 'bg-indigo-500' : qrScanStatus === 'success' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                      </div>
                      <p className="flex-1 font-semibold">{qrScanMessage}</p>
                      {qrScanStatus !== 'scanning' && (
                        <button 
                          type="button"
                          onClick={() => { setQrScanStatus('idle'); setQrScanMessage(''); }} 
                          className="text-gray-400 hover:text-gray-600 font-extrabold text-[10px] uppercase px-1.5 py-0.5 rounded-md hover:bg-white/50 cursor-pointer"
                        >
                          ปิด
                        </button>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">เลือกแบบเสื้อผ้า *</label>
                      <select
                        value={currentProductId}
                        onChange={(e) => handleProductChange(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-semibold"
                      >
                        {filteredProducts.map(p => (
                          <option key={p.id} value={p.id}>[{p.code}] {p.name} (฿{p.price})</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ตัวเลือกสีเสื้อผ้า *</label>
                      <select
                        value={currentColor}
                        onChange={(e) => handleColorChange(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-semibold"
                      >
                        {currentProdObj?.variants.map(v => (
                          <option key={v.color} value={v.color}>{v.color}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ตัวเลือกไซส์ *</label>
                      <select
                        value={currentSize}
                        onChange={(e) => setCurrentSize(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-bold"
                      >
                        {(currentProdObj?.variants.find(v => v.color === currentColor)?.sizes || []).map(sz => (
                          <option key={sz.size} value={sz.size}>
                            ไซส์ {sz.size} {sz.dimension ? `(${sz.dimension})` : ''} - คงเหลือ {sz.stock} ชิ้น
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {currentProdObj && (
                  <div className="flex flex-col md:flex-row items-center gap-4 bg-indigo-50/40 p-4 rounded-xl border border-indigo-100/50 justify-between">
                    <div className="flex items-center gap-3">
                      <img 
                        src={getProductDisplayImage(currentProdObj, '', currentColor)}
                        alt={currentProdObj.name}
                        className="w-14 h-14 object-cover rounded-lg border border-indigo-100 bg-white shadow-3xs shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div className="text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[9px] font-bold bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded uppercase">{currentProdObj.code}</span>
                          <span className="text-xs font-extrabold text-slate-800">{currentProdObj.name}</span>
                        </div>
                        <p className="text-xs text-indigo-600 font-bold mt-1">ราคา: {formatTHB(currentProdObj.price)} • สต็อกจองได้: <span className="text-emerald-600">{currentAvailableStock} ชิ้น</span></p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 w-full md:w-auto">
                      <div className="flex items-center gap-1.5 bg-white border rounded-xl px-2 py-1 shrink-0">
                        <span className="text-xs text-gray-400 font-bold">จำนวน:</span>
                        <input 
                          type="number"
                          min={1}
                          max={currentAvailableStock}
                          value={currentQty}
                          onChange={(e) => setCurrentQty(Math.max(1, Number(e.target.value)))}
                          className="w-12 text-center text-sm font-bold focus:outline-hidden"
                        />
                      </div>

                      <button 
                        type="submit"
                        disabled={submittingRes || currentAvailableStock === 0}
                        className="flex-1 md:flex-initial py-2.5 px-5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center justify-center gap-1.5"
                      >
                        <Radio className="w-4 h-4 text-white animate-pulse" />
                        {submittingRes ? 'กำลังล็อคสต็อก...' : 'ล็อคสต็อกเสนอขาย'}
                      </button>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>

          {/* Active Reservations (LIVE FEED) Card */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4">
            <div>
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-1.5">
                <Radio className="w-5 h-5 text-rose-500 animate-pulse" />
                2. บอร์ดสตรีมมิ่งจองเสื้อผ้าเรียลไทม์ (Live Stream Reserved Goods Feed)
              </h3>
              <p className="text-xs text-gray-500 mt-1">พนักงานทั้งหมดของร้านจะเห็นกระดานจองนี้พร้อมกันแบบเรียลไทม์ ป้องกันเสนอขายชนกันและการขายของขาดส่ง</p>
            </div>

            <div className="space-y-3.5 max-h-[500px] overflow-y-auto pr-1">
              {reservations.filter(r => r.status === 'holding').length === 0 ? (
                <div className="py-12 text-center text-gray-400 text-xs border border-dashed rounded-xl flex flex-col items-center justify-center">
                  <Radio className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="font-semibold">ไม่มีรายการจองสต็อกในขณะนี้</p>
                  <p className="text-gray-400 mt-0.5">เมื่อพนักงานล็อกสินค้าไว้คุยแชท รายการเสนอขายจะขึ้นสั่นแจ้งเตือนที่นี่ทันที!</p>
                </div>
              ) : (
                reservations.filter(r => r.status === 'holding').map((res) => {
                  const prod = products.find(p => p.id === res.productId);
                  const displayImage = prod ? getProductDisplayImage(prod, '', res.color) : "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=200";

                  return (
                    <div 
                      key={res.id} 
                      className="border border-slate-100 rounded-xl p-4 bg-slate-50/60 hover:bg-slate-50 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative overflow-hidden"
                    >
                      {/* Live pulsating highlight strip */}
                      <div className="absolute top-0 bottom-0 left-0 w-1 bg-rose-500 animate-pulse" />

                      <div className="flex items-center gap-3.5 min-w-0">
                        <img 
                          src={displayImage}
                          alt={res.productName}
                          className="w-12 h-12 object-cover rounded-lg border bg-white shadow-3xs"
                          referrerPolicy="no-referrer"
                        />
                        <div className="text-left min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold bg-rose-50 border border-rose-100 text-rose-700 px-2 py-0.5 rounded-full uppercase">
                              <span className="w-1.5 h-1.5 bg-rose-500 rounded-full animate-ping" />
                              กำลังคุยขาย (LIVE)
                            </span>
                            <span className="text-[10px] text-slate-500 font-semibold flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {new Date(res.createdAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                            </span>
                          </div>

                          <h4 className="font-bold text-gray-900 text-sm truncate">
                            {res.customerName} <span className="font-mono text-xs font-medium text-slate-400">({res.customerSocial})</span>
                          </h4>
                          <p className="text-xs text-slate-600 mt-1">
                            จองสินค้า: <strong className="text-indigo-600 font-bold">{res.productName}</strong> สี {res.color} (ไซส์ <span className="font-bold text-rose-600">{res.size}</span>) จำนวน <span className="font-extrabold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">{res.quantity} ชิ้น</span>
                          </p>
                          
                          <p className="text-[10px] text-gray-400 font-medium mt-1">
                            ล็อคสต็อกโดย: <strong className="text-indigo-600">{res.createdByDisplayName}</strong> ({res.createdByEmail})
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full md:w-auto shrink-0 md:justify-end">
                        <button 
                          onClick={() => handleCancelReservation(res)}
                          className="flex-1 md:flex-initial text-center py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition-all cursor-pointer"
                        >
                          ยกเลิกจอง / คืนสต็อก
                        </button>

                        <button 
                          onClick={() => handleCloseDeal(res)}
                          className="flex-1 md:flex-initial text-center py-2 px-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg transition-all shadow-xs flex items-center justify-center gap-1"
                        >
                          <CheckCircle className="w-4 h-4" />
                          ปิดการขายได้แล้ว!
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Completed / Cancelled History Log */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4">
            <h3 className="text-xs font-extrabold text-gray-400 uppercase tracking-widest">
              ประวัติการล็อคสต็อกสินค้าล่าสุดวันนี้
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-gray-500">
                <thead className="text-gray-700 uppercase bg-slate-50 rounded-lg">
                  <tr>
                    <th className="px-4 py-3 rounded-l-lg">ลูกค้า</th>
                    <th className="px-4 py-3">สินค้าที่ทำการจอง</th>
                    <th className="px-4 py-3">คนทำรายการ</th>
                    <th className="px-4 py-3 text-right rounded-r-lg">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px]">
                  {reservations.filter(r => r.status !== 'holding').length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-gray-400 italic">
                        ยังไม่มีประวัติการจองและปิดดีลในเซสชันปัจจุบัน
                      </td>
                    </tr>
                  ) : (
                    reservations.filter(r => r.status !== 'holding').slice(0, 10).map((res) => (
                      <tr key={res.id} className="hover:bg-slate-50/30">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-800">{res.customerName}</p>
                          <p className="text-[10px] text-gray-400 font-mono">{res.customerSocial}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-700">{res.productName}</p>
                          <p className="text-slate-400">สี {res.color} • ไซส์ {res.size} • x{res.quantity} ชิ้น</p>
                        </td>
                        <td className="px-4 py-3 text-gray-500">
                          {res.createdByDisplayName}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className={`inline-block px-2 py-0.5 rounded-md font-bold text-[10px] ${
                            res.status === 'completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {res.status === 'completed' ? '🎉 ปิดการขาย' : '❌ คืนสินค้า'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: REAL-TIME TEAM CHAT HUB */}
        <div className="xl:col-span-4 space-y-6">
          <div className="bg-slate-900 text-white rounded-2xl overflow-hidden shadow-md flex flex-col h-[650px] border border-slate-800">
            
            {/* Chat Pane Header */}
            <div className="bg-slate-950 px-4 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-indigo-400 animate-pulse" />
                <div className="text-left">
                  <h4 className="font-bold text-xs text-white uppercase tracking-wider">ห้องประสานงานแชททีมงาน</h4>
                  <p className="text-[9px] text-slate-500 font-semibold">อัปเดตงานขาย พูดคุยสอบถาม คืนสต็อกด่วน</p>
                </div>
              </div>
            </div>

            {/* Selector Tabs (Company Room vs Private Teammate Room) */}
            <div className="flex bg-slate-950/70 border-b border-slate-800 p-1">
              <button 
                onClick={() => setChatTab('group')}
                className={`flex-1 py-2 text-center font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  chatTab === 'group' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                แชทรวมบอร์ดใหญ่
              </button>
              
              <button 
                onClick={() => setChatTab('private')}
                className={`flex-1 py-2 text-center font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  chatTab === 'private' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                แชทส่วนตัวพนักงาน
              </button>
            </div>

            {/* Direct message teammate selector */}
            {chatTab === 'private' && (
              <div className="p-3 bg-slate-950/40 border-b border-slate-800 flex items-center gap-2">
                <span className="text-[10px] text-slate-500 font-bold uppercase shrink-0">ส่งถึง:</span>
                <select
                  value={selectedTeammateEmail}
                  onChange={(e) => setSelectedTeammateEmail(e.target.value)}
                  className="flex-1 bg-slate-900 text-slate-300 text-xs py-1.5 px-2.5 rounded-lg border border-slate-800 focus:outline-hidden font-semibold"
                >
                  {teammates.length === 0 ? (
                    <option value="">-- ไม่มีพนักงานคนอื่นออฟไลน์/ออนไลน์ --</option>
                  ) : (
                    teammates.map(tm => (
                      <option key={tm.email} value={tm.email}>{tm.name}</option>
                    ))
                  )}
                </select>
              </div>
            )}

            {/* Chat messages viewport */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {filteredMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 space-y-1 py-12">
                  <MessageSquare className="w-8 h-8 text-slate-700" />
                  <p className="text-xs font-bold">ยังไม่มีการคุยในห้องนี้</p>
                  <p className="text-[10px] text-slate-600">ทักทายทีมงานหรือปรึกษาออเดอร์สต็อกกันได้เลย!</p>
                </div>
              ) : (
                filteredMessages.map((msg) => {
                  const isMe = msg.senderEmail.toLowerCase() === user?.email?.toLowerCase();
                  
                  return (
                    <div 
                      key={msg.id} 
                      className={`flex flex-col max-w-[85%] ${isMe ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                    >
                      {/* Name of sender */}
                      {!isMe && (
                        <span className="text-[10px] text-indigo-400 font-extrabold mb-0.5 truncate max-w-[120px]">
                          {msg.senderName}
                        </span>
                      )}
                      
                      {/* Bubble */}
                      <div className={`p-3 rounded-2xl text-xs font-semibold leading-relaxed break-words ${
                        isMe 
                          ? 'bg-indigo-600 text-white rounded-tr-none' 
                          : 'bg-slate-800 text-slate-100 rounded-tl-none'
                      }`}>
                        {msg.text}
                      </div>

                      {/* Timestamp */}
                      <span className="text-[8px] text-slate-500 font-medium mt-0.5">
                        {new Date(msg.createdAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input Message Box */}
            <form onSubmit={handleSendMessage} className="p-3 bg-slate-950 border-t border-slate-800 flex gap-2">
              <input 
                type="text"
                placeholder={chatTab === 'group' ? "พิมพ์แชทประสานงานบอร์ดรวม..." : "ส่งข้อความแชทส่วนตัวแบบเรียลไทม์..."}
                value={newMessageText}
                onChange={(e) => setNewMessageText(e.target.value)}
                className="flex-1 bg-slate-900 border border-slate-800 text-white text-xs px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:border-indigo-500 font-semibold"
              />
              <button 
                type="submit"
                disabled={sendingMessage || !newMessageText.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-800 text-white p-2.5 rounded-xl cursor-pointer shadow-md flex items-center justify-center shrink-0"
                title="ส่งข้อความ"
              >
                <Send className="w-4.5 h-4.5" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Bill Success Modal with QR Code */}
      {isSuccessModalOpen && createdOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8 text-slate-800">
            <div className="bg-emerald-50 px-6 py-4 border-b border-emerald-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle className="w-5 h-5 animate-bounce" /> ปิดดีลและเปิดบิล {createdOrder.id} สำเร็จ!
              </h3>
              <button 
                onClick={() => {
                  setIsSuccessModalOpen(false);
                  setCreatedOrder(null);
                }}
                className="text-emerald-800 hover:text-emerald-950 p-1.5 rounded-lg hover:bg-emerald-100 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start max-h-[65vh] overflow-y-auto">
              
              {/* Copy Template Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    ยอดสรุปข้อความส่งในแชทให้ลูกค้า
                  </h4>
                  <button 
                    onClick={() => handleCopyToClipboard(generateBillText(createdOrder))}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "คัดลอกสำเร็จ!" : "ก็อปปี้บิล"}
                  </button>
                </div>
                
                <textarea 
                  readOnly
                  rows={10}
                  value={generateBillText(createdOrder)}
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs font-semibold text-slate-700 font-sans focus:outline-hidden resize-none select-all"
                  onClick={(e) => (e.target as any).select()}
                />
              </div>

              {/* QR Scan Generation */}
              <div className="space-y-4 text-center bg-slate-50/50 p-4 rounded-xl border border-dashed border-slate-200">
                <div>
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1 justify-center">
                    <QrCode className="w-3.5 h-3.5 text-indigo-500" /> สแกนจ่าย PROMPTPAY QR
                  </h4>
                  <p className="text-[11px] text-gray-400">สร้างจากยอดโอนออเดอร์อัตโนมัติ {formatTHB(createdOrder.total)}</p>
                </div>

                {settings?.promptPayId ? (
                  <div className="space-y-3">
                    <div className="bg-white p-3 rounded-xl inline-block shadow-xs border border-gray-100">
                      <img 
                        src={getPromptPayQrUrl(createdOrder.total)} 
                        alt="PromptPay QR Code" 
                        referrerPolicy="no-referrer"
                        className="w-44 h-44 mx-auto object-contain"
                        onError={(e) => {
                          (e.target as any).src = "https://placehold.co/200x200?text=PromptPay+API+Error";
                        }}
                      />
                    </div>
                    <div className="text-xs space-y-1 text-slate-700">
                      <p>พร้อมเพย์ ID: <span className="font-bold font-mono text-slate-900">{settings.promptPayId}</span></p>
                      <p>บัญชีผู้รับโอน: <span className="font-semibold text-slate-900">{settings.bankAccountName}</span> ({settings.bankName})</p>
                      <p className="text-[10px] text-indigo-600 font-semibold bg-indigo-50 px-2 py-1 rounded-full inline-block">เซฟรูปคิวอาร์ส่งในแชท ลูกค้าสแกนเสร็จระบบแจ้งเตือนทันที!</p>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-slate-400 text-xs">
                    <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                    <p>พนักงานไม่ได้ระบุรหัสพร้อมเพย์สำหรับสร้าง QR</p>
                    <p className="text-[10px] text-slate-400 mt-1">กรุณาแจ้งแอดมินหรือเจ้าของร้านให้ตั้งค่าระบบพร้อมเพย์ที่แถบการตั้งค่า</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-gray-50 px-6 py-4 border-t border-gray-100 flex items-center justify-end">
              <button 
                onClick={() => {
                  setIsSuccessModalOpen(false);
                  setCreatedOrder(null);
                }}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-xs transition-all cursor-pointer"
              >
                รับทราบ ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Confirmation Modal for Cancel Reservation & Close Deal */}
      {confirmModal.isOpen && confirmModal.reservation && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-slate-800">
            {/* Header */}
            <div className={`px-5 py-4 border-b flex items-center gap-2 ${
              confirmModal.type === 'cancel' 
                ? 'bg-rose-50 border-rose-100 text-rose-800' 
                : 'bg-indigo-50 border-indigo-100 text-indigo-800'
            }`}>
              {confirmModal.type === 'cancel' ? (
                <AlertCircle className="w-5 h-5 text-rose-600 animate-pulse shrink-0" />
              ) : (
                <ShoppingBag className="w-5 h-5 text-indigo-600 animate-bounce shrink-0" />
              )}
              <h3 className="text-sm font-bold">
                {confirmModal.type === 'cancel' ? 'ยืนยันการยกเลิกการจองสินค้า' : 'ยืนยันการปิดการขาย (เปิดบิล)'}
              </h3>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              <div className="text-xs space-y-2 text-gray-600 font-semibold">
                {confirmModal.type === 'cancel' ? (
                  <>
                    <p className="text-sm text-gray-800">
                      คุณต้องการยกเลิกการจองสินค้าของลูกค้า <span className="font-bold text-rose-600">"{confirmModal.reservation.customerName}"</span> ใช่หรือไม่?
                    </p>
                    <div className="bg-slate-50 p-3 rounded-xl space-y-1 text-[11px] border border-slate-100">
                      <p>👕 <span className="text-gray-400">เสื้อผ้า:</span> <span className="text-gray-800">{confirmModal.reservation.productName} ({confirmModal.reservation.productCode})</span></p>
                      <p>🎨 <span className="text-gray-400">สี:</span> <span className="text-gray-800">{confirmModal.reservation.color}</span> | 📐 <span className="text-gray-400">ไซส์:</span> <span className="text-gray-800">{confirmModal.reservation.size}</span></p>
                      <p>📦 <span className="text-gray-400">จำนวน:</span> <span className="text-gray-800 font-bold">{confirmModal.reservation.quantity} ชิ้น</span></p>
                    </div>
                    <p className="text-[10px] text-amber-600 font-bold bg-amber-50 p-2.5 rounded-lg">
                      ⚠️ หมายเหตุ: สต็อกสินค้าจำนวน {confirmModal.reservation.quantity} ชิ้น จะถูกดึงกลับเข้าคลังทันทีเพื่อให้พนักงานคนอื่นเสนอขายได้ต่อ
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-gray-800">
                      ลูกค้าตกลงซื้อสินค้าชิ้นนี้และต้องการสร้างออเดอร์ (เปิดบิล) ใช่หรือไม่?
                    </p>
                    <div className="bg-slate-50 p-3 rounded-xl space-y-1 text-[11px] border border-slate-100">
                      <p>👤 <span className="text-gray-400">ลูกค้า:</span> <span className="text-gray-800 font-bold">{confirmModal.reservation.customerName}</span> {confirmModal.reservation.customerSocial && <span className="text-gray-400 font-normal">({confirmModal.reservation.customerSocial})</span>}</p>
                      <p>👕 <span className="text-gray-400">เสื้อผ้า:</span> <span className="text-gray-800">{confirmModal.reservation.productName} ({confirmModal.reservation.productCode})</span></p>
                      <p>🎨 <span className="text-gray-400">รายละเอียด:</span> <span className="text-gray-800">สี{confirmModal.reservation.color} / ไซส์ {confirmModal.reservation.size} จำนวน {confirmModal.reservation.quantity} ชิ้น</span></p>
                    </div>

                    <div className="border-t border-slate-100 pt-3 space-y-1 text-xs">
                      <div className="flex justify-between text-gray-500 font-medium">
                        <span>ค่าสินค้า ({confirmModal.reservation.quantity} ชิ้น):</span>
                        <span>{formatTHB(confirmModal.reservation.price * confirmModal.reservation.quantity)}</span>
                      </div>
                      <div className="flex justify-between text-gray-500 font-medium">
                        <span>ค่าจัดส่ง:</span>
                        <span>{formatTHB(settings?.shippingFeeDefault !== undefined ? settings.shippingFeeDefault : 40)}</span>
                      </div>
                      <div className="flex justify-between text-slate-900 font-bold text-sm border-t border-dashed border-slate-200 pt-2">
                        <span>ยอดโอนสุทธิ:</span>
                        <span className="text-indigo-600">{formatTHB((confirmModal.reservation.price * confirmModal.reservation.quantity) + (settings?.shippingFeeDefault !== undefined ? settings.shippingFeeDefault : 40))}</span>
                      </div>
                    </div>

                    <p className="text-[10px] text-emerald-600 font-bold bg-emerald-50 p-2.5 rounded-lg">
                      ✨ ระบบจะทำการปิดจอง ล็อคออเดอร์นี้ และสร้างหน้าสรุปบัญชีพร้อมคิวอาร์โค้ดพร้อมเพย์ทันที!
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="bg-gray-50 px-5 py-3.5 border-t flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmModal({ isOpen: false, type: 'cancel', reservation: null })}
                className="px-4 py-2 bg-white hover:bg-gray-100 border border-gray-200 text-gray-700 rounded-xl font-bold text-xs transition-all cursor-pointer shadow-3xs"
              >
                ยกเลิก
              </button>
              
              {confirmModal.type === 'cancel' ? (
                <button
                  type="button"
                  onClick={() => handleCancelReservationConfirmed(confirmModal.reservation!)}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer shadow-xs"
                >
                  ยืนยันยกเลิกจอง
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleCloseDealConfirmed(confirmModal.reservation!)}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer shadow-xs"
                >
                  เปิดบิลปิดดีลเลย!
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { 
  collection, 
  onSnapshot, 
  doc, 
  getDoc,
  setDoc,
  updateDoc,
  writeBatch
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Product, Order, OrderItem, ShopSettings, ColorVariant } from '../types';
import { useShop } from '../context/ShopContext';
import { 
  Plus, 
  Trash2, 
  ShoppingBag, 
  User, 
  Phone, 
  MapPin, 
  MessageSquare, 
  Clipboard, 
  QrCode, 
  Check, 
  Copy, 
  DollarSign, 
  CheckCircle,
  FileText,
  PlusCircle,
  AlertTriangle,
  AlertCircle,
  Search,
  X
} from 'lucide-react';

export const getProductDisplayImage = (p: Product, queryText?: string, selectedColorName?: string) => {
  const q = (queryText || '').trim().toLowerCase();
  
  if (selectedColorName) {
    const variant = p.variants.find(v => v.color === selectedColorName || (v.colorCode && v.colorCode.toLowerCase() === selectedColorName.toLowerCase()));
    if (variant && variant.imageUrl) {
      return variant.imageUrl;
    }
  }

  if (q) {
    const matchedVariant = p.variants.find(v => {
      const colorCode = (v.colorCode || '').toLowerCase();
      const combined = (p.code + colorCode).toLowerCase();
      return (
        (combined && (q.includes(combined) || combined.includes(q))) ||
        (colorCode && q.includes(colorCode)) ||
        v.color.toLowerCase().includes(q)
      );
    });
    if (matchedVariant && matchedVariant.imageUrl) {
      return matchedVariant.imageUrl;
    }
  }

  return p.imageUrl || "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=500";
};

interface OrderCreatorProps {
  setActiveTab: (tab: string) => void;
  preselectedProduct?: Product | null;
  clearPreselectedProduct?: () => void;
}

export default function OrderCreator({ setActiveTab, preselectedProduct, clearPreselectedProduct }: OrderCreatorProps) {
  const { getShopCollection, getShopDoc, shopId } = useShop();
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  
  // Form states
  const [customerName, setCustomerName] = useState('');
  const [customerSocial, setCustomerSocial] = useState(''); // e.g. FB: Nong Som
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [notes, setNotes] = useState('');
  
  const [selectedItems, setSelectedItems] = useState<OrderItem[]>([]);
  const [shippingFee, setShippingFee] = useState<number>(40);
  const [discount, setDiscount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'transfer' | 'cod'>('transfer');

  // Currently choosing item
  const [currentProductId, setCurrentProductId] = useState('');
  const [currentColor, setCurrentColor] = useState('');
  const [currentSize, setCurrentSize] = useState<string>('');
  const [currentQty, setCurrentQty] = useState<number>(1);
  const [stockWarning, setStockWarning] = useState<string | null>(null);

  // Bill Result Modal
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lowStockAlerts, setLowStockAlerts] = useState<{ name: string; sku: string; remaining: number }[]>([]);

  // Product search inside Order Creator
  const [productSearch, setProductSearch] = useState('');

  // Filter products for the select dropdown
  const filteredProductsForOrder = products.filter(p => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return true;

    // 1. Basic properties
    if (p.name.toLowerCase().includes(q) || 
        p.code.toLowerCase().includes(q) || 
        p.category.toLowerCase().includes(q)) {
      return true;
    }

    // 2. Variants (colors) or size SKUs
    return p.variants.some(v => {
      const colorCode = (v.colorCode || '').toLowerCase();
      const combined = (p.code + colorCode).toLowerCase();
      if (combined.includes(q) || q.includes(combined)) return true;
      if (v.color.toLowerCase().includes(q)) return true;
      return (v.sizes || []).some(sz => {
        const sku = (sz.sku || '').toLowerCase();
        return sku.includes(q) || q.includes(sku);
      });
    });
  });

  // Auto-select first matching product when search matches something
  useEffect(() => {
    const q = productSearch.trim();
    if (q) {
      const matches = filteredProductsForOrder;
      if (matches.length > 0) {
        // If current selected product is not in the filtered matches, switch to the first match
        if (!matches.some(m => m.id === currentProductId)) {
          const firstMatch = matches[0];
          setCurrentProductId(firstMatch.id);
          
          // Let's also see if the search query exactly matches a specific variant's colorCode!
          const matchedVariant = firstMatch.variants.find(v => {
            const combined = (firstMatch.code + (v.colorCode || '')).toLowerCase();
            return combined === q.toLowerCase() || q.toLowerCase().includes(combined);
          });
          
          if (matchedVariant) {
            setCurrentColor(matchedVariant.color);
            const sizesList = matchedVariant.sizes || [];
            const firstSizeObj = sizesList.find(s => s.stock > 0) || sizesList[0];
            setCurrentSize(firstSizeObj ? firstSizeObj.size : '');
          } else {
            const firstVariant = firstMatch.variants[0];
            if (firstVariant) {
              setCurrentColor(firstVariant.color);
              const sizesList = firstVariant.sizes || [];
              const firstSizeObj = sizesList.find(s => s.stock > 0) || sizesList[0];
              setCurrentSize(firstSizeObj ? firstSizeObj.size : '');
            }
          }
        } else {
          // Current product is in matches, but maybe check if the query specifically targeted a different variant of it
          const currentProd = matches.find(m => m.id === currentProductId);
          if (currentProd) {
            const matchedVariant = currentProd.variants.find(v => {
              const combined = (currentProd.code + (v.colorCode || '')).toLowerCase();
              return combined === q.toLowerCase() || q.toLowerCase().includes(combined);
            });
            if (matchedVariant && currentColor !== matchedVariant.color) {
              setCurrentColor(matchedVariant.color);
              const sizesList = matchedVariant.sizes || [];
              const firstSizeObj = sizesList.find(s => s.stock > 0) || sizesList[0];
              setCurrentSize(firstSizeObj ? firstSizeObj.size : '');
            }
          }
        }
      }
    }
  }, [productSearch, products]);

  useEffect(() => {
    if (!shopId) return;

    // Real-time listener for products to keep stock sync in dropdowns
    const unsubscribeProd = onSnapshot(getShopCollection('products'), (snapshot) => {
      const productsData: Product[] = [];
      snapshot.forEach((doc) => {
        productsData.push({ id: doc.id, ...doc.data() } as Product);
      });
      setProducts(productsData);

      // If we had a preselected product from other tabs
      if (preselectedProduct) {
        setCurrentProductId(preselectedProduct.id);
        const firstVariant = preselectedProduct.variants[0];
        if (firstVariant) {
          setCurrentColor(firstVariant.color);
          const sizesList = firstVariant.sizes || [];
          const firstSizeObj = sizesList.find(s => s.stock > 0) || sizesList[0];
          setCurrentSize(firstSizeObj ? firstSizeObj.size : '');
        }
      } else if (productsData.length > 0 && !currentProductId) {
        const first = productsData[0];
        setCurrentProductId(first.id);
        if (first.variants[0]) {
          setCurrentColor(first.variants[0].color);
          const sizesList = first.variants[0].sizes || [];
          const firstSizeObj = sizesList.find(s => s.stock > 0) || sizesList[0];
          setCurrentSize(firstSizeObj ? firstSizeObj.size : '');
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'products');
    });

    // Fetch shop settings
    const unsubscribeSettings = onSnapshot(getShopDoc('settings', 'shop_settings'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as ShopSettings;
        setSettings(data);
        setShippingFee(data.shippingFeeDefault);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/shop_settings');
    });

    return () => {
      unsubscribeProd();
      unsubscribeSettings();
    };
  }, [preselectedProduct, shopId]);

  // Handle product dropdown change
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

  // Check stock of currently selected variant & size
  const checkCurrentStock = () => {
    const prod = products.find(p => p.id === currentProductId);
    if (!prod) return 0;
    const variant = prod.variants.find(v => v.color === currentColor);
    if (!variant) return 0;
    const sizeObj = (variant.sizes || []).find(s => s.size === currentSize);
    return sizeObj ? sizeObj.stock : 0;
  };

  const currentAvailableStock = checkCurrentStock();

  // Add selected variant to the order cart
  const handleAddItemToOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find(p => p.id === currentProductId);
    if (!prod) return;

    if (currentAvailableStock < currentQty) {
      alert(`⚠️ สินค้าในคลังไม่พอ! มีสต็อกเหลืออยู่ ${currentAvailableStock} ชิ้น เท่านั้น`);
      return;
    }

    // Check if item already exists in selected list, if so, merge quantities
    const existingIndex = selectedItems.findIndex(
      item => item.productId === currentProductId && 
              item.color === currentColor && 
              item.size === currentSize
    );

    if (existingIndex > -1) {
      const updated = [...selectedItems];
      const newQty = updated[existingIndex].quantity + currentQty;
      if (currentAvailableStock < newQty) {
        alert(`⚠️ ไม่สามารถเพิ่มสินค้าได้ เนื่องจากยอดรวมในตะกร้า (${newQty} ชิ้น) เกินสต็อกที่มี (${currentAvailableStock} ชิ้น)`);
        return;
      }
      updated[existingIndex].quantity = newQty;
      setSelectedItems(updated);
    } else {
      const variant = prod.variants.find(v => v.color === currentColor);
      const sizeObj = variant?.sizes?.find(s => s.size === currentSize);
      const resolvedSku = sizeObj?.sku || `${prod.code}${variant?.colorCode || ''}${currentSize}`;

      const newItem: OrderItem = {
        productId: currentProductId,
        productName: prod.name,
        productCode: resolvedSku,
        color: currentColor,
        size: currentSize,
        quantity: currentQty,
        price: prod.price
      };
      setSelectedItems([...selectedItems, newItem]);
    }

    // Reset quantity
    setCurrentQty(1);
    // Clear preselected
    if (clearPreselectedProduct) clearPreselectedProduct();
  };

  const handleRemoveItem = (index: number) => {
    setSelectedItems(selectedItems.filter((_, i) => i !== index));
  };

  const subtotal = selectedItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const total = Math.max(0, subtotal + shippingFee - discount);

  // Submit order to Firestore (with transactions / batches to securely decrement stocks)
  const handleSubmitOrder = async () => {
    if (selectedItems.length === 0) {
      alert("❌ กรุณาเลือกสินค้าอย่างน้อย 1 รายการเพื่อเปิดออเดอร์");
      return;
    }
    if (!customerName) {
      alert("❌ กรุณาระบุชื่อลูกค้า");
      return;
    }

    const orderId = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder: Order = {
      id: orderId,
      customerName,
      customerSocial: customerSocial || "FB Page",
      customerPhone: customerPhone || "-",
      customerAddress: customerAddress || "-",
      items: selectedItems,
      subtotal,
      shippingFee,
      discount,
      total,
      paymentMethod,
      status: 'pending', // default pending payment
      createdAt: Date.now(),
      notes: notes
    };

    try {
      const batch = writeBatch(db);

      // 1. Create order document
      batch.set(getShopDoc('orders', orderId), newOrder);

      // 2. Decrement stock for each item in the order and track low-stock items
      const lowStockItems: { name: string; sku: string; remaining: number }[] = [];
      const threshold = settings?.lowStockThreshold !== undefined ? settings.lowStockThreshold : 5;

      for (const item of selectedItems) {
        const prodRef = getShopDoc('products', item.productId);
        let prodSnap;
        try {
          prodSnap = await getDoc(prodRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `products/${item.productId}`);
          return;
        }
        
        if (prodSnap.exists()) {
          const prodData = prodSnap.data() as Product;
          const updatedVariants = prodData.variants.map(v => {
            if (v.color === item.color) {
              const updatedSizes = (v.sizes || []).map(s => {
                if (s.size === item.size) {
                  const newStock = Math.max(0, s.stock - item.quantity);
                  if (newStock <= threshold) {
                    const resolvedSku = s.sku || `${prodData.code}${v.colorCode || ''}${s.size}`;
                    lowStockItems.push({
                      name: `${prodData.name} (สี${v.color} - ไซส์ ${s.size})`,
                      sku: resolvedSku,
                      remaining: newStock
                    });
                  }
                  return { ...s, stock: newStock };
                }
                return s;
              });
              return { ...v, sizes: updatedSizes };
            }
            return v;
          });

          batch.update(prodRef, {
            variants: updatedVariants,
            totalSold: (prodData.totalSold || 0) + item.quantity
          });
        }
      }

      // 3. Create or update customer record
      const customerId = customerSocial ? `cust-${customerSocial.replace(/[^a-zA-Z0-9]/g, '_')}` : `cust-${Date.now()}`;
      const custRef = getShopDoc('customers', customerId);
      let custSnap;
      try {
        custSnap = await getDoc(custRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `customers/${customerId}`);
        return;
      }

      if (custSnap.exists()) {
        const custData = custSnap.data();
        batch.update(custRef, {
          totalOrders: (custData.totalOrders || 0) + 1,
          totalSpent: (custData.totalSpent || 0) + total,
          lastOrderAt: Date.now(),
          address: customerAddress || custData.address,
          phone: customerPhone || custData.phone,
          name: customerName
        });
      } else {
        const newCustomer = {
          id: customerId,
          name: customerName,
          social: customerSocial || "FB Page",
          phone: customerPhone || "-",
          address: customerAddress || "-",
          totalOrders: 1,
          totalSpent: total,
          lastOrderAt: Date.now(),
          notes: "ลูกค้าใหม่เปิดบิลแชท"
        };
        batch.set(custRef, newCustomer);
      }

      // Commit all DB operations together
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
        return;
      }

      // Store low stock alerts inside state to show in success popup
      setLowStockAlerts(lowStockItems);

      // Show success popup with Copy text and QR Code
      setCreatedOrder(newOrder);
      setIsSuccessModalOpen(true);

      // Reset form
      setCustomerName('');
      setCustomerSocial('');
      setCustomerPhone('');
      setCustomerAddress('');
      setNotes('');
      setSelectedItems([]);
      setDiscount(0);

    } catch (err) {
      console.error("Error creating order:", err);
      if (err instanceof Error && err.message.startsWith('{')) {
        alert("เกิดข้อผิดพลาดในการเข้าถึงฐานข้อมูล: " + err.message);
      } else {
        alert("เกิดข้อผิดพลาดในการบันทึกออเดอร์ กรุณาลองใหม่อีกครั้ง");
      }
    }
  };

  // Compile billing message to copy-paste back to customer chat
  const generateBillText = (order: Order) => {
    if (!settings) return "";

    const itemsText = order.items.map(
      item => `• ${item.productCode} (${item.productName}) [สี: ${item.color} | ไซส์: ${item.size}] x ${item.quantity} ชิ้น = ${item.price * item.quantity} บาท`
    ).join("\n");

    let template = settings.billTemplate;
    template = template.replace("{items}", itemsText);
    template = template.replace("{total}", order.total.toString());
    template = template.replace("{shipping}", order.shippingFee.toString());
    template = template.replace("{bankName}", settings.bankName);
    template = template.replace("{bankAccountNo}", settings.bankAccountNo);
    template = template.replace("{bankAccountName}", settings.bankAccountName);

    return template;
  };

  const handleCopyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // PromptPay QR Code generator URL
  const getPromptPayQrUrl = (amount: number) => {
    if (!settings?.promptPayId) return "";
    return `https://promptpay.io/${settings.promptPayId}/${amount}.png`;
  };

  const formatTHB = (num: number) => {
    return new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0 }).format(num);
  };

  const currentProdObj = products.find(p => p.id === currentProductId);

  return (
    <div className="space-y-6" id="order-creator-view">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">เปิดบิลออเดอร์ใหม่ (New Bill & Social Order)</h2>
          <p className="text-sm text-gray-500">สร้างออเดอร์จากการคุยแชทในเพจ, ตัดสต็อกเสื้อผ้าทันที และออกสรุปยอดให้โอนเงิน</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Order Item Selector & Customer Details */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Item Selector Form */}
          <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 space-y-4" id="select-product-form">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-indigo-500" /> 1. เลือกสินค้าและไซส์ที่ลูกค้าสั่งซื้อ
            </h3>
            
            {products.length === 0 ? (
              <div className="p-6 text-center text-gray-400 text-xs border border-dashed rounded-xl">
                ไม่มีสินค้าในระบบ กรุณาไปเพิ่มสินค้าในเมนูคลังสินค้าก่อนเปิดบิล
              </div>
            ) : (
              <div className="space-y-4">
                {/* Search box for products */}
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="พิมพ์รหัสแบบ, รหัสสี หรือ SKU เพื่อหาด่วน (เช่น RWH1, RBK1, หรือเดรสวินเทจ)..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-100 text-gray-900 text-sm pl-9 pr-8 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-medium placeholder-gray-400"
                  />
                  {productSearch && (
                    <button
                      type="button"
                      onClick={() => setProductSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 font-bold text-xs"
                    >
                      ล้าง
                    </button>
                  )}
                </div>

                <form onSubmit={handleAddItemToOrder} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  {/* Product Dropdown */}
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">แบบสินค้า *</label>
                    <select 
                      value={currentProductId}
                      onChange={(e) => handleProductChange(e.target.value)}
                      className="w-full bg-slate-50 border border-gray-100 text-gray-900 text-sm px-3 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-semibold"
                    >
                      {filteredProductsForOrder.map(p => (
                        <option key={p.id} value={p.id}>[{p.code}] {p.name.length > 25 ? p.name.substring(0, 25) + '...' : p.name} (฿{p.price})</option>
                      ))}
                      {filteredProductsForOrder.length === 0 && (
                        <option value="">-- ไม่พบสินค้าที่ค้นหา --</option>
                      )}
                    </select>
                  </div>

                {/* Color Variant Dropdown */}
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">สี / สีตัวเลือก *</label>
                  <select 
                    value={currentColor}
                    onChange={(e) => handleColorChange(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-100 text-gray-900 text-sm px-3 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-semibold"
                  >
                    {currentProdObj?.variants.map(v => (
                      <option key={v.color} value={v.color}>{v.color}</option>
                    ))}
                  </select>
                </div>

                {/* Size Dropdown */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ไซส์ *</label>
                  <select 
                    value={currentSize}
                    onChange={(e) => setCurrentSize(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-100 text-gray-900 text-sm px-3 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-bold"
                  >
                    {(currentProdObj?.variants.find(v => v.color === currentColor)?.sizes || []).map(sz => (
                      <option key={sz.size} value={sz.size}>
                        {sz.size} {sz.dimension ? `(${sz.dimension})` : ''} ({sz.stock} ตัว)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quantity Input */}
                <div className="md:col-span-1.5">
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">จำนวน *</label>
                  <input 
                    type="number" 
                    min={1}
                    required
                    value={currentQty}
                    onChange={(e) => setCurrentQty(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-gray-100 text-gray-900 text-sm text-center py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-bold"
                  />
                </div>

                {/* Add Button */}
                <div className="md:col-span-1.5">
                  <button 
                    type="submit"
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white p-2.5 rounded-xl font-bold flex items-center justify-center shadow-xs cursor-pointer hover:shadow-md transition-all"
                    title="เพิ่มรายการเสื้อผ้า"
                  >
                    <PlusCircle className="w-5 h-5" />
                  </button>
                </div>
              </form>
            </div>
          )}

            {/* Live stock count and real-time image preview card */}
            {currentProdObj && (
              <div className="flex flex-col sm:flex-row items-center gap-4 bg-indigo-50/40 p-4 rounded-xl border border-indigo-100/50">
                <img 
                  src={getProductDisplayImage(currentProdObj, productSearch, currentColor)} 
                  alt={currentProdObj.name}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-20 sm:h-20 object-cover rounded-xl border border-indigo-100 shrink-0 bg-white shadow-3xs transition-all duration-300"
                />
                <div className="min-w-0 flex-1 space-y-1 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                    <span className="font-mono font-bold text-[10px] text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full uppercase">
                      {currentProdObj.code}
                    </span>
                    <span className="text-[10px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded font-semibold">
                      {currentProdObj.category}
                    </span>
                  </div>
                  <h4 className="font-bold text-gray-950 text-sm sm:text-base truncate" title={currentProdObj.name}>{currentProdObj.name}</h4>
                  <p className="text-xs text-slate-500 font-medium">
                    ราคาขาย: <strong className="text-indigo-600 font-extrabold">฿{currentProdObj.price}</strong>
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5 text-xs font-semibold text-slate-600">
                    <span>คลังสต็อกพร้อมส่ง:</span>
                    <span className={`font-bold ${currentAvailableStock < 5 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {currentAvailableStock} ตัว ({currentColor || '-'} | ไไซส์ {currentSize || '-'})
                    </span>
                    {currentAvailableStock === 0 && (
                      <span className="text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded font-bold flex items-center gap-1 text-[10px]">
                        <AlertTriangle className="w-3.5 h-3.5" /> หมดสต็อก
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Customer Profile Form */}
          <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 space-y-4" id="customer-profile-form">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-1.5">
              <User className="w-4 h-4 text-indigo-500" /> 2. ข้อมูลลูกค้าและที่จัดส่งสินค้า
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ชื่อ-นามสกุลจริงลูกค้า *</label>
                <div className="relative">
                  <User className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input 
                    type="text" 
                    required
                    placeholder="เช่น คุณสมหญิง จิตใจดี"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm pl-9 pr-4 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-medium"
                  />
                </div>
              </div>
              
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ชื่อแอคเคานท์หน้าแชท (Facebook / IG) *</label>
                <div className="relative">
                  <MessageSquare className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input 
                    type="text" 
                    placeholder="เช่น FB: SomYing Lovely"
                    value={customerSocial}
                    onChange={(e) => setCustomerSocial(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm pl-9 pr-4 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-mono font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">เบอร์โทรศัพท์มือถือ</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input 
                    type="tel" 
                    placeholder="เช่น 0812345678"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm pl-9 pr-4 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-mono"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ที่จัดส่งพัสดุ (บ้านเลขที่ ตำบล อำเภอ จังหวัด รหัสไปรษณีย์)</label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <textarea 
                    rows={2}
                    placeholder="กรอกที่อยู่เต็มของลูกค้าเพื่อคัดลอกลงหน้าพัสดุจัดส่ง"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm pl-9 pr-4 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-medium"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">หมายเหตุการแพ็คหรือส่ง</label>
              <input 
                type="text" 
                placeholder="เช่น ใส่ถุงหอมเพิ่ม, ส่งของก่อนศุกร์นี้"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm px-3.5 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Right Side: Order Cart & Bill Checkout summary */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col h-full min-h-[400px] justify-between" id="order-cart-summary">
            <div>
              <h3 className="text-base font-bold text-gray-900 border-b border-gray-100 pb-3 mb-4 flex items-center justify-between">
                <span>ตระกร้าบิลเสื้อผ้า</span>
                <span className="bg-indigo-50 text-indigo-700 text-xs px-2.5 py-1 rounded-full font-bold">
                  {selectedItems.reduce((sum, i) => sum + i.quantity, 0)} ชิ้น
                </span>
              </h3>

              {selectedItems.length === 0 ? (
                <div className="py-12 text-center text-gray-400 text-xs flex flex-col items-center justify-center">
                  <ShoppingBag className="w-10 h-10 text-gray-200 mb-2" />
                  <p className="font-semibold">บิลยังไม่มีสินค้า</p>
                  <p className="text-gray-400 mt-1">เลือกเสื้อผ้าด้านซ้ายและกดบวกเพื่อเพิ่มลงบิล</p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1">
                  {selectedItems.map((item, index) => {
                    const prod = products.find(p => p.id === item.productId);
                    const itemImage = prod ? getProductDisplayImage(prod, '', item.color) : "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=200";

                    return (
                      <div key={index} className="flex items-center gap-3 justify-between text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <img 
                          src={itemImage} 
                          alt={item.productName} 
                          className="w-10 h-10 rounded object-cover border border-slate-200 shrink-0 bg-white shadow-3xs"
                          referrerPolicy="no-referrer"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-indigo-600 shrink-0 text-[10px]">[{item.productCode}]</span>
                            <h4 className="font-semibold text-slate-800 truncate pr-2">{item.productName}</h4>
                          </div>
                          <p className="text-gray-500 text-[11px]">
                            สี: {item.color} • ไซส์: <span className="font-bold text-indigo-600">{item.size}</span> • {item.quantity} ชิ้น
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-slate-900">{formatTHB(item.price * item.quantity)}</span>
                          <button 
                            onClick={() => handleRemoveItem(index)}
                            className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Price Calculations */}
            <div className="space-y-4 pt-4 border-t border-gray-100 mt-6">
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-gray-500">
                  <span>ราคาเสื้อผ้ารวม (Subtotal):</span>
                  <span className="font-semibold text-gray-900">{formatTHB(subtotal)}</span>
                </div>
                
                {/* Shipping Fee Selector */}
                <div className="flex items-center justify-between text-gray-500">
                  <span>ค่าจัดส่ง (Shipping):</span>
                  <div className="flex items-center gap-2">
                    <input 
                      type="number" 
                      min={0}
                      value={shippingFee}
                      onChange={(e) => setShippingFee(Number(e.target.value))}
                      className="w-12 bg-gray-50 border text-center rounded font-bold font-mono py-0.5 text-xs text-gray-800"
                    />
                    <span>บาท</span>
                  </div>
                </div>

                {/* Discount Input */}
                <div className="flex items-center justify-between text-gray-500">
                  <span>ส่วนลดบิล (Discount):</span>
                  <div className="flex items-center gap-2">
                    <input 
                      type="number" 
                      min={0}
                      value={discount}
                      onChange={(e) => setDiscount(Number(e.target.value))}
                      className="w-12 bg-gray-50 border text-center rounded font-bold font-mono py-0.5 text-xs text-rose-600"
                    />
                    <span>บาท</span>
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="flex items-center justify-between text-gray-500 pt-1">
                  <span>วิธีการชำระเงิน:</span>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => setPaymentMethod('transfer')}
                      className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all cursor-pointer ${paymentMethod === 'transfer' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                    >
                      โอนเงินผ่านธนาคาร
                    </button>
                    <button 
                      onClick={() => setPaymentMethod('cod')}
                      className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all cursor-pointer ${paymentMethod === 'cod' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                    >
                      เก็บปลายทาง (COD)
                    </button>
                  </div>
                </div>
              </div>

              {/* Total Row */}
              <div className="flex justify-between items-center border-t border-gray-100 pt-3">
                <span className="text-sm font-bold text-gray-800">ยอดสุทธิที่ลูกค้าโอน:</span>
                <span className="text-xl font-bold text-indigo-600">{formatTHB(total)}</span>
              </div>

              <button 
                onClick={handleSubmitOrder}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl cursor-pointer shadow-sm hover:shadow-md hover:scale-[1.01] transition-all flex items-center justify-center gap-1.5"
              >
                <CheckCircle className="w-4 h-4" /> เปิดออเดอร์ & สร้างใบสรุป
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Success Billing Modal (Copy Bill & QR Code) */}
      {isSuccessModalOpen && createdOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8">
            <div className="bg-emerald-50 px-6 py-4 border-b border-emerald-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle className="w-5 h-5" /> เปิดบิลออเดอร์ {createdOrder.id} สำเร็จ!
              </h3>
              <button 
                onClick={() => {
                  setIsSuccessModalOpen(false);
                  setCreatedOrder(null);
                }}
                className="text-emerald-800 hover:text-emerald-950 p-1.5 rounded-lg hover:bg-emerald-100 transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start max-h-[65vh] overflow-y-auto">
              
              {/* Copy-paste Template Text */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-indigo-500" /> ข้อความสรุปยอดเงินแชท
                  </h4>
                  <button 
                    onClick={() => handleCopyToClipboard(generateBillText(createdOrder))}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "คัดลอกสำเร็จ!" : "ก็อปปี้ข้อความบิล"}
                  </button>
                </div>
                
                <textarea 
                  readOnly
                  rows={11}
                  value={generateBillText(createdOrder)}
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs font-medium text-slate-700 font-sans focus:outline-hidden resize-none select-all"
                  onClick={(e) => (e.target as any).select()}
                />
              </div>

              {/* Bank Info and Dynamic PromptPay QR */}
              <div className="space-y-4 text-center bg-slate-50/50 p-4 rounded-xl border border-dashed border-slate-200">
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1 justify-center">
                    <QrCode className="w-3.5 h-3.5 text-indigo-500" /> สแกนจ่าย PROMPTPAY QR
                  </h4>
                  <p className="text-[11px] text-gray-400">สร้างจากยอดโอนออเดอร์นี้อัตโนมัติ {formatTHB(createdOrder.total)}</p>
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
                      <p>บัญชี: <span className="font-semibold text-slate-900">{settings.bankAccountName}</span></p>
                      <p className="text-[10px] text-indigo-600 font-semibold bg-indigo-50 px-2 py-1 rounded-full inline-block">เซฟรูปคิวอาร์โค้ดส่งให้ลูกค้าในแชทได้เลย!</p>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-slate-400 text-xs">
                    <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                    <p>ไม่ได้ตั้งค่า PromptPay ID</p>
                    <button 
                      onClick={() => {
                        setIsSuccessModalOpen(false);
                        setActiveTab('settings');
                      }}
                      className="text-indigo-600 font-bold hover:underline mt-1"
                    >
                      ไปตั้งค่าพร้อมเพย์เพื่อสร้าง QR อัตโนมัติ
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* In-app Low Stock alerts */}
            {lowStockAlerts.length > 0 && (
              <div className="mx-6 mb-6 p-4 bg-rose-50 border border-rose-100 rounded-xl space-y-2">
                <h4 className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-500" /> ตรวจพบสินค้าใกล้หมดหลังเปิดบิล! (เกณฑ์สต็อกต่ำ {settings?.lowStockThreshold !== undefined ? settings.lowStockThreshold : 5} ชิ้น)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {lowStockAlerts.map((it, idx) => (
                    <div key={idx} className="bg-white p-2.5 rounded-lg border border-rose-100 flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-700 truncate mr-2" title={it.name}>
                        {it.name}
                      </span>
                      <span className="text-rose-600 font-bold shrink-0 bg-rose-50 px-2 py-0.5 rounded-md">
                        เหลือ {it.remaining}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-gray-50 px-6 py-4 border-t border-gray-100 flex items-center justify-end">
              <button 
                onClick={() => {
                  setIsSuccessModalOpen(false);
                  setCreatedOrder(null);
                  setActiveTab('orders'); // go to orders list
                }}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-xs transition-all cursor-pointer"
              >
                ไปหน้าตรวจสอบคำสั่งซื้อ (เช็คสลิป)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

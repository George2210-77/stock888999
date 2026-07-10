import React, { useState, useEffect } from 'react';
import { 
  collection, 
  onSnapshot, 
  updateDoc, 
  doc, 
  getDoc,
  writeBatch
} from 'firebase/firestore';
import { db } from '../firebase';
import { Order, OrderStatus, DeliveryProvider, Product } from '../types';
import { useShop } from '../context/ShopContext';
import { compressImage } from '../utils/imageCompressor';
import { 
  Search, 
  Filter, 
  Clock, 
  CheckCircle, 
  Truck, 
  XCircle, 
  Clipboard, 
  Eye, 
  Calendar, 
  User, 
  Tag, 
  Phone, 
  MapPin, 
  ChevronDown, 
  Upload, 
  ExternalLink, 
  Check, 
  Copy,
  Plus,
  X
} from 'lucide-react';

interface OrderManagerProps {
  selectedOrderFromDashboard?: Order | null;
  clearSelectedOrderFromDashboard?: () => void;
}

const PROVIDERS: { name: DeliveryProvider; label: string; trackingUrl: (code: string) => string }[] = [
  { name: 'FLASH', label: 'Flash Express', trackingUrl: (code) => `https://www.flashexpress.co.th/tracking/?k=${code}` },
  { name: 'EMS', label: 'ไปรษณีย์ไทย (EMS)', trackingUrl: (code) => `https://track.thailandpost.co.th/?trackNumber=${code}` },
  { name: 'KERRY', label: 'Kerry Express / J&T', trackingUrl: (code) => `https://th.kerryexpress.com/th/track/?track=${code}` },
  { name: 'J&T', label: 'J&T Express', trackingUrl: (code) => `https://www.jtexpress.co.th/index/query/index.html?slider=0&billNo=${code}` },
  { name: 'NINJAVAN', label: 'Ninja Van', trackingUrl: (code) => `https://www.ninjavan.co/th-th/tracking?v=2&id=${code}` },
  { name: 'OTHER', label: 'ขนส่งอื่นๆ', trackingUrl: (code) => '#' },
];

export default function OrderManager({ selectedOrderFromDashboard, clearSelectedOrderFromDashboard }: OrderManagerProps) {
  const { getShopCollection, getShopDoc, shopId } = useShop();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus | 'All'>('All');

  // Detail Modal controller
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  // Shipping form states
  const [deliveryProvider, setDeliveryProvider] = useState<DeliveryProvider>('FLASH');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [copiedTracking, setCopiedTracking] = useState(false);

  // Slip upload/verify helper state
  const [slipImage, setSlipImage] = useState('');
  const [slipFileBase64, setSlipFileBase64] = useState<string>('');
  const [slipAmount, setSlipAmount] = useState<number>(0);
  const [slipDateTime, setSlipDateTime] = useState<string>('');
  const [isUploadingSlip, setIsUploadingSlip] = useState(false);

  useEffect(() => {
    if (!shopId) return;

    const unsubscribe = onSnapshot(getShopCollection('orders'), (snapshot) => {
      const ordersData: Order[] = [];
      snapshot.forEach((doc) => {
        ordersData.push({ id: doc.id, ...doc.data() } as Order);
      });
      setOrders(ordersData.sort((a, b) => b.createdAt - a.createdAt));
      setLoading(false);

      // Handle opening selected order from dashboard deep-link
      if (selectedOrderFromDashboard) {
        const found = ordersData.find(o => o.id === selectedOrderFromDashboard.id);
        if (found) {
          setSelectedOrder(found);
          setDeliveryProvider(found.deliveryProvider || 'FLASH');
          setTrackingNumber(found.trackingNumber || '');
          setSlipFileBase64('');
          setSlipAmount(found.total);
          setSlipDateTime(new Date().toISOString().substring(0, 16));
          setIsDetailModalOpen(true);
        }
        if (clearSelectedOrderFromDashboard) clearSelectedOrderFromDashboard();
      }
    });

    return unsubscribe;
  }, [selectedOrderFromDashboard, shopId]);

  // Handle Order Status updates
  const handleUpdateStatus = async (orderId: string, newStatus: OrderStatus) => {
    try {
      await updateDoc(getShopDoc('orders', orderId), { status: newStatus });
      // update state
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder({ ...selectedOrder, status: newStatus });
      }
    } catch (err) {
      console.error("Error updating order status:", err);
    }
  };

  // Revert stock if order is cancelled
  const handleCancelOrder = async (order: Order) => {
    if (!order) return;
    try {
      const batch = writeBatch(db);
      
      // 1. Cancel Order Document
      batch.update(getShopDoc('orders', order.id), { status: 'cancelled' });

      // 2. Increment stock back
      if (order.items && Array.isArray(order.items)) {
        for (const item of order.items) {
          if (!item.productId) continue;
          const prodRef = getShopDoc('products', item.productId);
          const prodSnap = await getDoc(prodRef);

          if (prodSnap.exists()) {
            const prodData = prodSnap.data() as Product;
            const updatedVariants = (prodData.variants || []).map(v => {
              if (v.color === item.color) {
                const updatedSizes = (v.sizes || []).map(s => {
                  if (s.size === item.size) {
                    return { ...s, stock: (s.stock || 0) + item.quantity };
                  }
                  return s;
                });
                return { ...v, sizes: updatedSizes };
              }
              return v;
            });

            batch.update(prodRef, {
              variants: updatedVariants,
              totalSold: Math.max(0, (prodData.totalSold || 0) - item.quantity)
            });
          }
        }
      }

      // 3. Decrement customer stats
      const customerId = order.customerSocial ? `cust-${order.customerSocial.replace(/[^a-zA-Z0-9]/g, '_')}` : '';
      if (customerId) {
        const custRef = getShopDoc('customers', customerId);
        const custSnap = await getDoc(custRef);
        if (custSnap.exists()) {
          const custData = custSnap.data() as any;
          batch.update(custRef, {
            totalOrders: Math.max(0, (custData.totalOrders || 0) - 1),
            totalSpent: Math.max(0, (custData.totalSpent || 0) - order.total)
          });
        }
      }

      await batch.commit();
      setIsDetailModalOpen(false);
      setSelectedOrder(null);
      alert("⚠️ ยกเลิกออเดอร์สำเร็จ! ได้ทำคืนสินค้าและจำนวนสต็อกเข้าคลังเรียบร้อยแล้ว");
    } catch (err) {
      console.error("Error cancelling order:", err);
      alert("ไม่สามารถยกเลิกคำสั่งซื้อได้: " + (err instanceof Error ? err.message : String(err)));
    }
  };

  // Confirm shipping tracking code
  const handleSaveTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !trackingNumber) return;

    try {
      await updateDoc(getShopDoc('orders', selectedOrder.id), {
        status: 'shipped',
        deliveryProvider,
        trackingNumber,
        shippedAt: Date.now()
      });

      setSelectedOrder({
        ...selectedOrder,
        status: 'shipped',
        deliveryProvider,
        trackingNumber,
        shippedAt: Date.now()
      });

      alert("📦 บันทึกข้อมูลพัสดุและอัพเดทสถานะจัดส่งสำเร็จ!");
    } catch (err) {
      console.error("Error saving tracking number:", err);
    }
  };

  const handleSlipFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const compressed = await compressImage(file, 800, 0.7);
      setSlipFileBase64(compressed);
    } catch (err) {
      console.error("Image compression error:", err);
      alert("เกิดข้อผิดพลาดในการบีบอัดรูปภาพ: " + (err instanceof Error ? err.message : String(err)));
    }
  };

  // Upload/Save payment slip
  const handleUploadSlip = async () => {
    if (!selectedOrder) return;
    
    // We can use the uploaded Base64 image, or fallback to a placeholder if they want a quick confirm
    const finalImage = slipFileBase64 || "https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?w=500&auto=format&fit=crop&q=60";
    const finalAmount = Number(slipAmount) || selectedOrder.total;
    const finalDate = slipDateTime ? new Date(slipDateTime).toISOString() : new Date().toISOString();

    setIsUploadingSlip(true);
    try {
      const paymentSlipData = {
        imageUrl: finalImage,
        amount: finalAmount,
        transferDateTime: finalDate,
        verified: true
      };

      await updateDoc(getShopDoc('orders', selectedOrder.id), {
        status: 'paid',
        paymentSlip: paymentSlipData
      });

      setSelectedOrder({
        ...selectedOrder,
        status: 'paid',
        paymentSlip: paymentSlipData
      });

      // Update local orders list state
      setOrders(prev => prev.map(o => o.id === selectedOrder.id ? { ...o, status: 'paid', paymentSlip: paymentSlipData } : o));

      alert("✅ ตรวจสอบสลิปและคัดกรองการรับชำระเรียบร้อย!");
    } catch (err) {
      console.error("Error uploading slip:", err);
      alert("เกิดข้อผิดพลาดในการบันทึกข้อมูลสลิป: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsUploadingSlip(false);
    }
  };

  // Compile copy text for customer about tracking
  const generateTrackingMessage = (order: Order) => {
    const prov = PROVIDERS.find(p => p.name === order.deliveryProvider);
    const trackingUrl = prov ? prov.trackingUrl(order.trackingNumber || '') : '#';
    
    return `✨ ร้าน Chic & Cozy จัดส่งพัสดุเรียบร้อยแล้วค่า ✨\n\n📌 คุณลูกค้า: ${order.customerName}\n📦 รหัสสั่งซื้อ: ${order.id}\n🚚 ขนส่ง: ${prov?.label || 'Flash Express'}\n🎫 เลขพัสดุ (Tracking Number): ${order.trackingNumber}\n🔗 ตรวจสอบสถานะการจัดส่งได้ที่ลิงก์นี้เลยนะคะ:\n${trackingUrl}\n\nได้รับพัสดุแล้ว แวะมารีวิวความน่ารักกันในแชทได้นะคะ ขอบคุณมากๆ เลยค่ะ 💕`;
  };

  const handleCopyTrackingMessage = (order: Order) => {
    navigator.clipboard.writeText(generateTrackingMessage(order));
    setCopiedTracking(true);
    setTimeout(() => setCopiedTracking(false), 2000);
  };

  // Filter orders
  const filteredOrders = orders.filter(o => {
    const matchesSearch = o.customerName.toLowerCase().includes(search.toLowerCase()) || 
                          o.id.toLowerCase().includes(search.toLowerCase()) || 
                          o.customerSocial.toLowerCase().includes(search.toLowerCase()) || 
                          o.customerPhone.includes(search);
    const matchesStatus = selectedStatus === 'All' || o.status === selectedStatus;
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'pending':
        return <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full border border-amber-100"><Clock className="w-3 h-3 animate-pulse" /> รอโอนเงิน</span>;
      case 'paid':
        return <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-100"><CheckCircle className="w-3 h-3" /> โอนแล้ว / รอส่ง</span>;
      case 'shipped':
        return <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-full border border-indigo-100"><Truck className="w-3 h-3" /> ส่งพัสดุแล้ว</span>;
      case 'cancelled':
        return <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 bg-gray-50 text-gray-400 rounded-full border border-gray-100"><XCircle className="w-3 h-3" /> ยกเลิกคำสั่งซื้อ</span>;
    }
  };

  const formatTHB = (num: number) => {
    return new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0 }).format(num);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" id="order-manager-view">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-900">ระบบตรวจสอบคำสั่งซื้อ (Order Management)</h2>
        <p className="text-sm text-gray-500">เช็คสลิปโอนเงิน ใส่เลขพัสดุ และจัดส่งยืนยันในแชทให้ลูกค้า</p>
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input 
            type="text" 
            placeholder="ค้นหาด้วย รหัสบิล, ชื่อลูกค้า, ชื่อเฟส/ไอจี..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-gray-50 text-gray-900 placeholder-gray-400 pl-10 pr-4 py-2 rounded-xl text-sm border border-gray-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button 
            onClick={() => setSelectedStatus('All')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${selectedStatus === 'All' ? 'bg-slate-800 text-white' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
          >
            ทั้งหมด ({orders.length})
          </button>
          <button 
            onClick={() => setSelectedStatus('pending')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${selectedStatus === 'pending' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'}`}
          >
            รอโอน ({orders.filter(o => o.status === 'pending').length})
          </button>
          <button 
            onClick={() => setSelectedStatus('paid')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${selectedStatus === 'paid' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}
          >
            รอส่ง ({orders.filter(o => o.status === 'paid').length})
          </button>
          <button 
            onClick={() => setSelectedStatus('shipped')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${selectedStatus === 'shipped' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'}`}
          >
            ส่งแล้ว ({orders.filter(o => o.status === 'shipped').length})
          </button>
          <button 
            onClick={() => setSelectedStatus('cancelled')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${selectedStatus === 'cancelled' ? 'bg-gray-400 text-white' : 'bg-gray-50 text-gray-400 hover:bg-gray-100'}`}
          >
            ยกเลิก ({orders.filter(o => o.status === 'cancelled').length})
          </button>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500 uppercase font-semibold">
                <th className="py-4 px-5">รหัสสั่งซื้อ</th>
                <th className="py-4 px-4">ลูกค้า (แชทเพจ)</th>
                <th className="py-4 px-4">วันที่เปิดบิล</th>
                <th className="py-4 px-4 text-right">ยอดสุทธิ</th>
                <th className="py-4 px-4 text-center">วิธีชำระ</th>
                <th className="py-4 px-4">สถานะ</th>
                <th className="py-4 px-5 text-right">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400 text-sm">
                    <Eye className="w-12 h-12 text-gray-150 mx-auto mb-2" />
                    ไม่มีคำสั่งซื้อที่ค้นหาหรือยังไม่มีออเดอร์ในระบบ
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  return (
                    <tr key={order.id} className="hover:bg-gray-50/50 transition-all text-sm text-gray-800">
                      <td className="py-4 px-5">
                        <span className="font-mono font-bold text-indigo-600">{order.id}</span>
                      </td>
                      <td className="py-4 px-4">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-gray-800">{order.customerName}</p>
                          <span className="text-xs text-indigo-500 font-medium bg-indigo-50/70 px-1.5 py-0.5 rounded-md font-mono">{order.customerSocial}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-gray-500 text-xs">
                        {new Date(order.createdAt).toLocaleDateString('th-TH', { month: 'short', day: 'numeric', year: 'numeric' })}<br/>
                        {new Date(order.createdAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                      </td>
                      <td className="py-4 px-4 text-right font-bold text-gray-900">{formatTHB(order.total)}</td>
                      <td className="py-4 px-4 text-center">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${order.paymentMethod === 'cod' ? 'bg-purple-50 text-purple-700 border border-purple-100' : 'bg-blue-50 text-blue-700 border border-blue-100'}`}>
                          {order.paymentMethod === 'cod' ? 'ปลายทาง (COD)' : 'โอนผ่านธนาคาร'}
                        </span>
                      </td>
                      <td className="py-4 px-4">{getStatusBadge(order.status)}</td>
                      <td className="py-4 px-5">
                        <div className="flex items-center justify-end">
                          <button 
                            onClick={() => {
                              setSelectedOrder(order);
                              setDeliveryProvider(order.deliveryProvider || 'FLASH');
                              setTrackingNumber(order.trackingNumber || '');
                              setSlipFileBase64('');
                              setSlipAmount(order.total);
                              setSlipDateTime(new Date().toISOString().substring(0, 16));
                              setIsDetailModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg shadow-sm transition-all cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> ตรวจสอบออเดอร์
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Check & Fulfillment Details Modal */}
      {isDetailModalOpen && selectedOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8">
            {/* Modal Header */}
            <div className="bg-slate-50 px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase font-mono bg-indigo-100 text-indigo-700 px-2.5 py-1 rounded-md">ออเดอร์ #{selectedOrder.id}</span>
                <h3 className="text-base font-bold text-gray-900">รายละเอียดคำสั่งซื้อของลูกค้า</h3>
              </div>
              <button 
                onClick={() => {
                  setIsDetailModalOpen(false);
                  setSelectedOrder(null);
                }}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start max-h-[75vh] overflow-y-auto">
              {/* Left Column (Customer Details, Products list, Total price) */}
              <div className="lg:col-span-7 space-y-6">
                
                {/* Customer Information Card */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-2">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1"><User className="w-3.5 h-3.5" /> รายละเอียดลูกค้าผู้สั่งซื้อ</h4>
                  <div className="text-xs space-y-1.5 text-gray-700">
                    <p className="text-sm font-semibold text-gray-900">{selectedOrder.customerName}</p>
                    <p>ช่องทางติดต่อ: <span className="font-mono font-semibold text-indigo-600">{selectedOrder.customerSocial}</span></p>
                    <p>เบอร์ติดต่อ: <span className="font-mono">{selectedOrder.customerPhone}</span></p>
                    <p className="flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" /> 
                      <span>ที่อยู่จัดส่ง: {selectedOrder.customerAddress}</span>
                    </p>
                    {selectedOrder.notes && (
                      <p className="bg-amber-50 text-amber-800 p-1.5 rounded border border-amber-100 font-medium">💡 โน้ตบิล: {selectedOrder.notes}</p>
                    )}
                  </div>
                </div>

                {/* Items ordered List */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">รายการสินค้าในบิล</h4>
                  <div className="divide-y divide-gray-100 border rounded-xl overflow-hidden bg-white">
                    {selectedOrder.items.map((item, index) => (
                      <div key={index} className="p-3 flex items-center justify-between text-xs hover:bg-gray-50/50">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-indigo-600">[{item.productCode}]</span>
                            <span className="font-semibold text-gray-800">{item.productName}</span>
                          </div>
                          <p className="text-gray-500">สีตัวเลือก: <span className="font-bold">{item.color}</span> • ไซส์: <span className="font-bold text-indigo-600">{item.size}</span></p>
                        </div>
                        <div className="text-right">
                          <span className="font-medium">{item.quantity} x {formatTHB(item.price)}</span>
                          <p className="font-bold text-gray-950 mt-0.5">{formatTHB(item.price * item.quantity)}</p>
                        </div>
                      </div>
                    ))}
                    
                    {/* Calculations Summary block */}
                    <div className="p-3 bg-slate-50/60 text-xs space-y-1.5 text-gray-600">
                      <div className="flex justify-between">
                        <span>ค่าเสื้อผ้ารวม (Subtotal):</span>
                        <span>{formatTHB(selectedOrder.subtotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>ค่าจัดส่ง (Shipping):</span>
                        <span>+{formatTHB(selectedOrder.shippingFee)}</span>
                      </div>
                      {selectedOrder.discount > 0 && (
                        <div className="flex justify-between text-rose-600">
                          <span>ส่วนลด (Discount):</span>
                          <span>-{formatTHB(selectedOrder.discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-bold text-sm text-indigo-700 pt-1.5 border-t border-slate-200">
                        <span>ยอดโอนสุทธิทั้งหมด:</span>
                        <span>{formatTHB(selectedOrder.total)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column (Slip verification / Courier and Tracking Input) */}
              <div className="lg:col-span-5 space-y-6">
                
                {/* 1. Slip Verification (Only for transfer payment method) */}
                {selectedOrder.paymentMethod === 'transfer' && (
                  <div className="bg-white p-4 rounded-xl border border-gray-100 space-y-4">
                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-indigo-500" /> ตรวจสอบสลิปการโอนเงิน (Slip Verification)
                    </h4>

                    {selectedOrder.paymentSlip ? (
                      <div className="space-y-3">
                        <div className="bg-slate-100 p-2 rounded-lg text-center">
                          <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100 font-bold inline-block">
                            สลิปได้รับการอนุมัติเรียบร้อยแล้ว
                          </span>
                        </div>
                        <div className="aspect-[3/4] relative bg-slate-150 rounded-xl overflow-hidden border">
                          <img 
                            src={selectedOrder.paymentSlip.imageUrl} 
                            alt="Payment Slip" 
                            className="w-full h-full object-cover" 
                          />
                        </div>
                        <div className="text-xs text-gray-500 space-y-1 bg-slate-50 p-2 rounded-lg font-medium">
                          <p>ยอดเงินบนสลิป: <span className="font-bold text-gray-900">{formatTHB(selectedOrder.paymentSlip.amount)}</span></p>
                          <p>วันที่ทำรายการ: {new Date(selectedOrder.paymentSlip.transferDateTime).toLocaleString('th-TH')}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {slipFileBase64 ? (
                          <div className="space-y-3 p-3 bg-indigo-50/40 rounded-xl border border-indigo-150 animate-fadeIn">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-indigo-700">พรีวิวรูปสลิปที่อัพโหลด:</span>
                              <button
                                type="button"
                                onClick={() => setSlipFileBase64('')}
                                className="text-xs text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
                              >
                                ลบรูปนี้
                              </button>
                            </div>
                            <div className="aspect-[3/4] relative bg-slate-100 rounded-lg overflow-hidden border border-indigo-100">
                              <img 
                                src={slipFileBase64} 
                                alt="Selected Slip Preview" 
                                className="w-full h-full object-contain" 
                              />
                            </div>
                            
                            <div className="space-y-2.5">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">ยอดโอน (บาท)</label>
                                <input 
                                  type="number"
                                  value={slipAmount}
                                  onChange={(e) => setSlipAmount(Number(e.target.value))}
                                  className="w-full bg-white border border-slate-200 text-gray-900 text-xs px-2.5 py-1.5 rounded-lg focus:outline-hidden font-bold"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">วันเวลาที่โอน</label>
                                <input 
                                  type="datetime-local"
                                  value={slipDateTime}
                                  onChange={(e) => setSlipDateTime(e.target.value)}
                                  className="w-full bg-white border border-slate-200 text-gray-900 text-xs px-2.5 py-1.5 rounded-lg focus:outline-hidden font-semibold"
                                />
                              </div>
                            </div>

                            <button 
                              type="button"
                              disabled={isUploadingSlip}
                              onClick={handleUploadSlip}
                              className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white font-bold text-xs rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-100"
                            >
                              {isUploadingSlip ? (
                                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                              ) : (
                                <CheckCircle className="w-3.5 h-3.5" />
                              )}
                              ยืนยันรูปสลิปและปรับสถานะเป็นชำระแล้ว
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <label className="border-2 border-dashed border-gray-200 hover:border-indigo-400 rounded-xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-all bg-slate-50 hover:bg-indigo-50/10 min-h-36">
                              <input 
                                type="file" 
                                accept="image/*" 
                                className="hidden" 
                                onChange={handleSlipFileChange}
                              />
                              <Upload className="w-7 h-7 text-gray-400 mb-1.5" />
                              <span className="text-xs font-bold text-gray-700">อัพโหลดรูปภาพสลิปเงินโอน</span>
                              <span className="text-[10px] text-gray-400 mt-0.5">เลือกรูปสลิปหรือถ่ายภาพสลิปส่งจากเครื่อง</span>
                            </label>

                            <div className="pt-2 border-t border-slate-100">
                              <button 
                                type="button"
                                onClick={handleUploadSlip}
                                className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1"
                              >
                                คอนเฟิร์มด่วน (ไม่มีรูปสลิป)
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 2. Courier and Tracking input */}
                {selectedOrder.status !== 'cancelled' && (selectedOrder.status === 'paid' || selectedOrder.status === 'shipped') && (
                  <div className="bg-white p-4 rounded-xl border border-gray-100 space-y-4">
                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-indigo-500" /> จัดเตรียมและส่งพัสดุ (Courier & tracking)
                    </h4>

                    <form onSubmit={handleSaveTracking} className="space-y-3">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">เลือกบริษัทขนส่ง</label>
                        <select 
                          value={deliveryProvider}
                          onChange={(e) => setDeliveryProvider(e.target.value as DeliveryProvider)}
                          className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-xs px-2.5 py-1.5 rounded-lg focus:outline-hidden font-semibold"
                        >
                          {PROVIDERS.map(p => <option key={p.name} value={p.name}>{p.label}</option>)}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">รหัสพัสดุสินค้า (Tracking Code)</label>
                        <input 
                          type="text" 
                          required
                          placeholder="กรอกเลขพัสดุ เช่น TH0142..."
                          value={trackingNumber}
                          onChange={(e) => setTrackingNumber(e.target.value.toUpperCase().replace(/\s/g, ''))}
                          className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-xs px-2.5 py-1.5 rounded-lg focus:outline-hidden font-mono font-bold"
                        />
                      </div>

                      <button 
                        type="submit"
                        className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Truck className="w-3.5 h-3.5" /> บันทึกเลขพัสดุและแจ้งส่ง
                      </button>
                    </form>

                    {/* Copy Tracking details back to chat */}
                    {selectedOrder.status === 'shipped' && (
                      <div className="pt-2 border-t border-slate-100 text-center space-y-2">
                        <button 
                          onClick={() => handleCopyTrackingMessage(selectedOrder)}
                          className="inline-flex items-center gap-1 text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-3 py-2 rounded-lg transition-all cursor-pointer w-full justify-center"
                        >
                          {copiedTracking ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedTracking ? "คัดลอกสำเร็จ!" : "ก็อปปี้ข้อความแจ้งพัสดุส่งแชท"}
                        </button>
                        <p className="text-[10px] text-gray-400">สำหรับส่งแชทให้ลูกค้ายืนยันและตรวจสอบสถานะ</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Cancel & Delete Actions block */}
                {selectedOrder.status !== 'cancelled' && (
                  <div className="pt-4 border-t text-right">
                    {confirmCancelId === selectedOrder.id ? (
                      <div className="flex flex-col sm:flex-row items-center justify-end gap-2 bg-rose-50 p-3 rounded-xl border border-rose-100 animate-fadeIn">
                        <span className="text-xs text-rose-700 font-bold">⚠️ ยืนยันยกเลิกออเดอร์นี้? สต็อกสินค้าจะคืนเข้าคลังทันที</span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              handleCancelOrder(selectedOrder);
                              setConfirmCancelId(null);
                            }}
                            className="text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-lg transition-all cursor-pointer shadow-3xs"
                          >
                            ยืนยันยกเลิก
                          </button>
                          <button
                            onClick={() => setConfirmCancelId(null)}
                            className="text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button 
                        onClick={() => setConfirmCancelId(selectedOrder.id)}
                        className="text-xs font-bold text-rose-500 hover:text-rose-700 hover:bg-rose-50 px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                      >
                        ยกเลิกออเดอร์นี้ (สต็อกจะคืนคลัง)
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

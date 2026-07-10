import React, { useState, useEffect } from 'react';
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  limit,
  doc
} from 'firebase/firestore';
import { db } from '../firebase';
import { Order, Product } from '../types';
import { useShop } from '../context/ShopContext';
import { 
  TrendingUp, 
  ShoppingBag, 
  Users, 
  Coins, 
  AlertCircle, 
  Truck, 
  CheckCircle2, 
  Clock, 
  ChevronRight,
  ArrowUpRight
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  BarChart, 
  Bar, 
  Cell 
} from 'recharts';

interface DashboardProps {
  setActiveTab: (tab: string) => void;
  setSelectedOrder?: (order: Order) => void;
}

export default function Dashboard({ setActiveTab, setSelectedOrder }: DashboardProps) {
  const { getShopCollection, getShopDoc, shopId } = useShop();
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(5);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!shopId) return;

    // Real-time listener for orders
    const qOrders = query(getShopCollection('orders'), orderBy('createdAt', 'desc'));
    const unsubscribeOrders = onSnapshot(qOrders, (snapshot) => {
      const ordersData: Order[] = [];
      snapshot.forEach((doc) => {
        ordersData.push({ id: doc.id, ...(doc.data() as any) } as Order);
      });
      setOrders(ordersData);
      setLoading(false);
    });

    // Real-time listener for products
    const unsubscribeProducts = onSnapshot(getShopCollection('products'), (snapshot) => {
      const productsData: Product[] = [];
      snapshot.forEach((doc) => {
        productsData.push({ id: doc.id, ...(doc.data() as any) } as Product);
      });
      setProducts(productsData);
    });

    // Real-time listener for shop settings to get the threshold
    const unsubscribeSettings = onSnapshot(getShopDoc('settings', 'shop_settings'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.lowStockThreshold !== undefined) {
          setLowStockThreshold(Number(data.lowStockThreshold));
        }
      }
    });

    return () => {
      unsubscribeOrders();
      unsubscribeProducts();
      unsubscribeSettings();
    };
  }, [shopId]);


  // Compute metrics
  const activeOrders = orders.filter(o => o.status !== 'cancelled');
  const totalSales = activeOrders.filter(o => o.status !== 'pending').reduce((sum, o) => sum + o.total, 0);
  
  // Pending payment orders count
  const pendingPaymentCount = orders.filter(o => o.status === 'pending').length;
  // Paid but not shipped count
  const pendingShipmentCount = orders.filter(o => o.status === 'paid').length;
  
  // Low stock warning (any individual variant size's stock is below or equal to threshold)
  const lowStockProducts = products.filter(p => {
    return p.variants.some(variant => {
      return (variant.sizes || []).some(sz => sz.stock <= lowStockThreshold);
    });
  });

  // Calculate daily sales for chart (last 7 days)
  const getChartData = () => {
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - i);
      return {
        dateStr: d.toLocaleDateString('th-TH', { month: 'short', day: 'numeric' }),
        rawDate: d.toDateString(),
        sales: 0,
        ordersCount: 0
      };
    }).reverse();

    orders.forEach(order => {
      if (order.status !== 'cancelled' && order.status !== 'pending') {
        const orderDate = new Date(order.createdAt).toDateString();
        const chartDay = last7Days.find(d => d.rawDate === orderDate);
        if (chartDay) {
          chartDay.sales += order.total;
          chartDay.ordersCount += 1;
        }
      }
    });

    return last7Days;
  };

  const chartData = getChartData();

  // Calculate sales by categories
  const getCategoryData = () => {
    const categories: { [key: string]: number } = {};
    orders.forEach(order => {
      if (order.status !== 'cancelled') {
        order.items.forEach(item => {
          const cat = item.productCode.startsWith('TS') ? 'เสื้อยืด' : 
                    item.productCode.startsWith('DR') ? 'เดรส' : 
                    item.productCode.startsWith('PT') ? 'กางเกง' : 
                    item.productCode.startsWith('CD') ? 'เสื้อคลุม' : 'อื่นๆ';
          categories[cat] = (categories[cat] || 0) + (item.price * item.quantity);
        });
      }
    });

    return Object.keys(categories).map(name => ({
      name,
      value: categories[name]
    })).sort((a, b) => b.value - a.value);
  };

  const categoryData = getCategoryData();
  const COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6'];

  // format currency
  const formatTHB = (num: number) => {
    return new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0 }).format(num);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="relative w-16 h-16">
          <div className="absolute top-0 left-0 w-full h-full border-4 border-indigo-200 rounded-full animate-ping"></div>
          <div className="absolute top-0 left-0 w-full h-full border-4 border-indigo-600 rounded-full border-t-transparent animate-spin"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" id="dashboard-tab-view">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex items-center justify-between transition-all hover:shadow-md" id="metric-card-sales">
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-500">ยอดขายสุทธิทั้งหมด</p>
            <p className="text-2xl font-bold text-gray-900">{formatTHB(totalSales)}</p>
            <span className="text-xs text-emerald-600 font-medium flex items-center gap-1 mt-1">
              <ArrowUpRight className="w-3.5 h-3.5" /> จากออเดอร์ชำระเงินแล้ว
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
            <Coins className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex items-center justify-between transition-all hover:shadow-md" id="metric-card-orders">
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-500">ออเดอร์ทั้งหมด</p>
            <p className="text-2xl font-bold text-gray-900">{orders.filter(o => o.status !== 'cancelled').length} รายการ</p>
            <span className="text-xs text-gray-400 mt-1 block">
              ยกเลิกแล้ว {orders.filter(o => o.status === 'cancelled').length} ออเดอร์
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <ShoppingBag className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex items-center justify-between transition-all hover:shadow-md" id="metric-card-pending-pay">
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-500">รอชำระเงิน / รอเช็คสลิป</p>
            <p className={`text-2xl font-bold ${pendingPaymentCount > 0 ? 'text-amber-600' : 'text-gray-900'}`}>
              {pendingPaymentCount} ออเดอร์
            </p>
            <span className="text-xs text-amber-500 font-medium flex items-center gap-1 mt-1">
              <Clock className="w-3.5 h-3.5" /> ต้องคอนเฟิร์มแชทลูกค้า
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex items-center justify-between transition-all hover:shadow-md" id="metric-card-pending-ship">
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-500">ต้องแพ็คและจัดส่ง</p>
            <p className={`text-2xl font-bold ${pendingShipmentCount > 0 ? 'text-indigo-600' : 'text-gray-900'}`}>
              {pendingShipmentCount} ออเดอร์
            </p>
            <span className="text-xs text-indigo-500 font-medium flex items-center gap-1 mt-1">
              <Truck className="w-3.5 h-3.5" /> ชำระเงินแล้ว รอส่งพัสดุ
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
            <Truck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Warnings & Notices */}
      {lowStockProducts.length > 0 && (
        <div className="bg-rose-50 border border-rose-100 rounded-2xl p-4 flex gap-3 items-start" id="low-stock-banner">
          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-rose-800">สินค้าสต็อกต่ำกว่าเกณฑ์การขาย ({lowStockProducts.length} รายการ)</h4>
            <p className="text-xs text-rose-600">เสื้อผ้าบางแบบมีบางไซส์หรือสีเหลือน้อยกว่าหรือเท่ากับ {lowStockThreshold} ชิ้น แนะนำเพิ่มสต็อกสินค้าหรือปิดรหัสจองในไลฟ์แชท</p>
            <div className="flex flex-wrap gap-2 mt-2">
              {lowStockProducts.slice(0, 4).map(p => (
                <span key={p.id} className="text-xs bg-white text-rose-700 px-2.5 py-1 rounded-full border border-rose-200 font-medium">
                  {p.code} - {p.name.length > 18 ? p.name.substring(0, 18) + '...' : p.name}
                </span>
              ))}
              {lowStockProducts.length > 4 && (
                <span className="text-xs text-rose-700 font-bold self-center px-1">+{lowStockProducts.length - 4} เพิ่มเติม</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trend Area Chart */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 lg:col-span-2 space-y-4" id="sales-trend-section">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-500" /> สถิติยอดขายล่าสุด (7 วันที่ผ่านมา)
            </h3>
            <span className="text-xs text-gray-500">สรุปยอดขายรายวัน</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="dateStr" tick={{ fontSize: 11, fill: '#6b7280' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} />
                <Tooltip 
                  formatter={(value: any) => [formatTHB(value), 'ยอดโอน']}
                  contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #f1f5f9', fontFamily: 'Inter' }}
                />
                <Area type="monotone" dataKey="sales" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorSales)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Categories Bar Chart */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 space-y-4" id="sales-categories-section">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-gray-900">สินค้าขายดีแยกตามกลุ่ม</h3>
            <span className="text-xs text-gray-500">อิงตามยอดขาย (บาท)</span>
          </div>
          {categoryData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center text-gray-400 p-5">
              <ShoppingBag className="w-12 h-12 text-gray-200 mb-2" />
              <p className="text-sm">ยังไม่มีข้อมูลการขายสินค้า</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryData.slice(0, 5)} layout="vertical" margin={{ top: 5, right: 5, left: -10, bottom: 5 }}>
                    <XAxis type="number" hide />
                    <YAxis dataKey="name" type="category" tick={{ fontSize: 11, fill: '#374151', fontWeight: 500 }} width={60} />
                    <Tooltip 
                      formatter={(value: any) => [formatTHB(value), 'ยอดขาย']}
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #f1f5f9' }}
                    />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={16}>
                      {categoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {categoryData.slice(0, 4).map((item, index) => (
                  <div key={item.name} className="flex items-center justify-between text-xs border-b border-gray-50 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></span>
                      <span className="font-medium text-gray-700">{item.name}</span>
                    </div>
                    <span className="font-bold text-gray-900">{formatTHB(item.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Access & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Orders */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 space-y-4" id="recent-orders-section">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-gray-900">ออเดอร์ล่าสุดวันนี้</h3>
            <button 
              onClick={() => setActiveTab('orders')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-0.5"
            >
              ดูทั้งหมด <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center text-gray-400">
              <ShoppingBag className="w-12 h-12 text-gray-100 mb-2" />
              <p className="text-sm">ไม่มีออเดอร์ในระบบ</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {orders.slice(0, 5).map((order) => {
                const isPaid = order.status === 'paid';
                const isShipped = order.status === 'shipped';
                const isPending = order.status === 'pending';
                const isCancelled = order.status === 'cancelled';
                
                return (
                  <div key={order.id} className="flex items-center justify-between py-3 hover:bg-gray-50 rounded-lg px-2 transition-colors">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-indigo-600">{order.id}</span>
                        <span className="text-sm font-medium text-gray-800">{order.customerName}</span>
                      </div>
                      <p className="text-xs text-gray-400">
                        {order.customerSocial} • {new Date(order.createdAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-sm font-bold text-gray-900">{formatTHB(order.total)}</span>
                      {isPaid && (
                        <span className="text-xs font-semibold px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> โอนแล้ว
                        </span>
                      )}
                      {isShipped && (
                        <span className="text-xs font-semibold px-2 py-1 rounded-md bg-indigo-50 text-indigo-700 flex items-center gap-1">
                          <Truck className="w-3.5 h-3.5" /> ส่งแล้ว
                        </span>
                      )}
                      {isPending && (
                        <span className="text-xs font-semibold px-2 py-1 rounded-md bg-amber-50 text-amber-700 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> รอเงินโอน
                        </span>
                      )}
                      {isCancelled && (
                        <span className="text-xs font-semibold px-2 py-1 rounded-md bg-gray-50 text-gray-400">
                          ยกเลิก
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Hot Selling Items */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 space-y-4" id="best-sellers-section">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-gray-900">สินค้าขายดียอดฮิตประจำร้าน</h3>
            <button 
              onClick={() => setActiveTab('products')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-0.5"
            >
              คลังสินค้า <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {products.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center text-gray-400">
              <ShoppingBag className="w-12 h-12 text-gray-100 mb-2" />
              <p className="text-sm">ไม่มีข้อมูลสินค้าในสต็อก</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {products
                .sort((a, b) => b.totalSold - a.totalSold)
                .slice(0, 4)
                .map((product) => {
                  const totalStock = product.variants.reduce((sum, variant) => {
                    return sum + (variant.sizes || []).reduce((sSum, sz) => sSum + sz.stock, 0);
                  }, 0);

                  return (
                    <div key={product.id} className="flex items-center gap-3">
                      <img 
                        src={product.imageUrl} 
                        alt={product.name} 
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-lg object-cover shrink-0 bg-gray-100 border border-gray-100" 
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-semibold text-gray-800 truncate pr-2">{product.name}</h4>
                          <span className="text-xs font-bold text-indigo-600 shrink-0">ขายแล้ว {product.totalSold} ชิ้น</span>
                        </div>
                        <div className="flex justify-between items-center text-xs text-gray-500">
                          <span className="font-mono text-[11px] bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">{product.code}</span>
                          <span className={`${totalStock < 10 ? 'text-rose-600 font-semibold' : 'text-gray-400'}`}>
                            สต็อกคงเหลือ: {totalStock} ชิ้น
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

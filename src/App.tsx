import React, { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { Product, Order } from './types';
import { useShop } from './context/ShopContext';
import LoginScreen from './components/LoginScreen';
import Dashboard from './components/Dashboard';
import OrderCreator from './components/OrderCreator';
import OrderManager from './components/OrderManager';
import ProductManager from './components/ProductManager';
import PostTemplateManager from './components/PostTemplateManager';
import FinanceManager from './components/FinanceManager';
import CustomerManager from './components/CustomerManager';
import SettingsManager from './components/SettingsManager';
import SystemReview from './components/SystemReview';
import SellerAcc from './components/SellerAcc';
import { 
  LayoutDashboard, 
  PlusCircle, 
  ClipboardList, 
  Package, 
  Users, 
  Settings, 
  Menu, 
  X,
  Store,
  Clock,
  ShieldCheck,
  Zap,
  FileText,
  Wallet,
  Sparkles,
  LogOut
} from 'lucide-react';

export default function App() {
  const { user, loading, shop, shopId, role, logout, getShopDoc } = useShop();
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shopName, setShopName] = useState<string>('Chic & Cozy');
  const [logoUrl, setLogoUrl] = useState<string>('');

  // Deep linkage states between tabs
  const [preselectedProductForCaption, setPreselectedProductForCaption] = useState<Product | null>(null);
  const [preselectedProductForOrder, setPreselectedProductForOrder] = useState<Product | null>(null);
  const [selectedOrderFromDashboard, setSelectedOrderFromDashboard] = useState<Order | null>(null);

  // Load shop settings live
  useEffect(() => {
    if (!shopId) return;

    const unsubscribe = onSnapshot(getShopDoc('settings', 'shop_settings'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.shopName) {
          setShopName(data.shopName);
        }
        if (data.logoUrl) {
          setLogoUrl(data.logoUrl);
        } else {
          setLogoUrl('');
        }
      }
    });

    return unsubscribe;
  }, [shopId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-slate-400 text-xs font-bold uppercase tracking-wider">กำลังโหลดข้อมูลระบบ...</p>
      </div>
    );
  }

  if (!user || !shop) {
    return <LoginScreen />;
  }


  // Handle navigating to Post Template Generator with a preselected product
  const handleSelectProductForCaption = (product: Product) => {
    setPreselectedProductForCaption(product);
    setActiveTab('post-templates');
  };

  // Handle navigating to Order Creator with a preselected product
  const handleSelectProductForOrder = (product: Product) => {
    setPreselectedProductForOrder(product);
    setActiveTab('order-creator');
  };

  // Handle navigating to Order Details from Dashboard order clicking
  const handleSelectOrderFromDashboard = (order: Order) => {
    setSelectedOrderFromDashboard(order);
    setActiveTab('orders');
  };

  const navItems = [
    { id: 'dashboard', label: 'แผงควบคุมสถิติ', icon: LayoutDashboard, desc: 'สรุปรายได้ ยอดขาย และสต็อกเตือนภัย' },
    { id: 'seller-acc', label: 'ระบบผู้ช่วยทีมขาย (Seller Acc)', icon: Zap, desc: 'จองเสื้อผ้าเรียลไทม์ และแชทประสานงาน' },
    { id: 'order-creator', label: 'เปิดบิลแชท / สรุปยอด', icon: PlusCircle, desc: 'คีย์ยอดเสื้อผ้า เจน QR สรุปเงินโอน' },
    { id: 'orders', label: 'เช็คยอดโอน / ส่งของ', icon: ClipboardList, desc: 'ตรวจสลิปพรีวิว แนบเลขแทร็กกิ้งพัสดุ' },
    { id: 'products', label: 'คลังสินค้าและสต็อก', icon: Package, desc: 'จัดการแบบเสื้อผ้า ไซส์ และจองไลฟ์' },
    { id: 'post-templates', label: 'ระบบสร้างเทมเพลตโพสต์', icon: FileText, desc: 'รวมเฉดสี ไซส์ สต็อกพร้อมส่ง คัดลอกง่าย' },
    { id: 'finance', label: 'รายรับ-รายจ่ายอื่นๆ', icon: Wallet, desc: 'สรุปงบบัญชีร้าน บันทึกค่าใช้จ่ายและแนบสลิป' },
    { id: 'customers', label: 'ทำเนียบรายชื่อลูกค้า', icon: Users, desc: 'ยอดช้อปปิ้งสะสม บันทึกไซส์/ที่อยู่' },
    { id: 'system-review', label: 'รีวิวและแนะนำระบบ', icon: Sparkles, desc: 'วิเคราะห์โครงสร้างนวัตกรรม และเทคโนโลยีแนะนำ' },
    { id: 'settings', label: 'ตั้งค่าระบบหลังบ้าน', icon: Settings, desc: 'เลขพร้อมเพย์ บัญชีธนาคาร และบิลชำระ' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex" id="main-admin-layout">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-72 bg-slate-900 border-r border-slate-800 text-slate-300 shrink-0 select-none">
        {/* Brand Header */}
        <div className="h-20 flex items-center px-6 border-b border-slate-800 gap-2.5 animate-fade-in">
          {logoUrl ? (
            <div className="w-9 h-9 rounded-xl overflow-hidden border border-slate-800 shrink-0 shadow-md">
              <img src={logoUrl} alt="Shop Logo" className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shrink-0 shadow-md">
              <Store className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-bold text-sm text-white tracking-wide truncate">{shopName} Admin</h1>
            <p className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3 h-3 text-emerald-500" /> ระบบหลังบ้านร้านเสื้อผ้า
            </p>
          </div>
        </div>

        {/* Sidebar Nav Items */}
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl transition-all text-left cursor-pointer group ${
                  isActive 
                    ? 'bg-indigo-600 text-white font-bold shadow-lg shadow-indigo-900/20' 
                    : 'hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
                <div className="min-w-0">
                  <span className="text-xs block font-bold">{item.label}</span>
                  <span className={`text-[9px] truncate block ${isActive ? 'text-indigo-200' : 'text-slate-500 group-hover:text-slate-400'}`}>
                    {item.desc}
                  </span>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/40 text-center">
          <div className="flex items-center justify-center gap-1 text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
            <Zap className="w-3.5 h-3.5 text-indigo-500" /> เวอร์ชันพรีเมียม 2026
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Row */}
        <header className="h-20 bg-white border-b border-gray-100 flex items-center justify-between px-6 lg:px-8 shrink-0">
          {/* Mobile Menu Open Toggle Button */}
          <div className="flex items-center gap-3 lg:hidden">
            <button 
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-xl"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 min-w-0">
              {logoUrl ? (
                <div className="w-8 h-8 rounded-lg overflow-hidden border border-gray-100 shrink-0">
                  <img src={logoUrl} alt="Shop Logo" className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shrink-0">
                  <Store className="w-4.5 h-4.5" />
                </div>
              )}
              <span className="font-bold text-sm text-gray-900 truncate">{shopName} Back-office</span>
            </div>
          </div>

          {/* Desktop Left Header (Date and Greeting) */}
          <div className="hidden lg:block text-xs font-semibold text-slate-400 flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-500" />
            ระบบปฏิบัติการหลังบ้าน • วันที่ {new Date().toLocaleDateString('th-TH', { weekday: 'long', month: 'long', day: 'numeric' })}
          </div>

          {/* Right Header: User Avatar and Role Badge */}
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <span className="text-xs font-bold text-gray-900 block truncate max-w-[150px]">{user.displayName || user.email}</span>
              <div className="flex items-center gap-1.5 justify-end mt-0.5">
                <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-md ${
                  role === 'owner' 
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' 
                    : role === 'Admin' 
                      ? 'bg-blue-50 text-blue-700 border border-blue-100' 
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                }`}>
                  {role === 'owner' ? '👑 เจ้าของร้าน' : role === 'Admin' ? '🛡️ แอดมิน' : '👤 พนักงาน'}
                </span>
                <span className="text-[9px] text-emerald-600 font-bold">● ออนไลน์</span>
              </div>
            </div>
            {/* Avatar */}
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 font-extrabold text-sm relative group" title={user.email || ''}>
              {user.displayName ? user.displayName.substring(0, 2).toUpperCase() : 'US'}
            </div>
            {/* Logout button */}
            <button
              onClick={logout}
              className="bg-rose-50 hover:bg-rose-100 text-rose-600 p-2.5 rounded-xl border border-rose-100 transition-all cursor-pointer flex items-center gap-1.5 text-xs font-bold shrink-0"
              title="ออกจากระบบ"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">ออกจากระบบ</span>
            </button>
          </div>
        </header>

        {/* Inner Main Tab Contents */}
        <main className="flex-1 overflow-y-auto px-6 py-6 lg:px-8 space-y-6">
          {activeTab === 'dashboard' && (
            <Dashboard 
              setActiveTab={setActiveTab} 
              setSelectedOrder={handleSelectOrderFromDashboard} 
            />
          )}
          {activeTab === 'seller-acc' && (
            <SellerAcc />
          )}
          {activeTab === 'order-creator' && (
            <OrderCreator 
              setActiveTab={setActiveTab}
              preselectedProduct={preselectedProductForOrder}
              clearPreselectedProduct={() => setPreselectedProductForOrder(null)}
            />
          )}
          {activeTab === 'orders' && (
            <OrderManager 
              selectedOrderFromDashboard={selectedOrderFromDashboard}
              clearSelectedOrderFromDashboard={() => setSelectedOrderFromDashboard(null)}
            />
          )}
          {activeTab === 'products' && (
            <ProductManager 
              onSelectProductForCaption={handleSelectProductForCaption}
              setActiveTab={setActiveTab}
            />
          )}
          {activeTab === 'post-templates' && (
            <PostTemplateManager 
              initialProductForCaption={preselectedProductForCaption}
              clearInitialProduct={() => setPreselectedProductForCaption(null)}
            />
          )}
          {activeTab === 'finance' && (
            <FinanceManager />
          )}
          {activeTab === 'customers' && (
            <CustomerManager />
          )}
          {activeTab === 'system-review' && (
            <SystemReview />
          )}
          {activeTab === 'settings' && (
            <SettingsManager />
          )}
        </main>
      </div>

      {/* Mobile Drawer Navigation Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs lg:hidden flex">
          <div className="w-72 bg-slate-900 text-slate-300 flex flex-col animate-in slide-in-from-left duration-200">
            {/* Header */}
            <div className="h-20 flex items-center justify-between px-6 border-b border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                {logoUrl ? (
                  <div className="w-8 h-8 rounded-lg overflow-hidden border border-slate-800 shrink-0">
                    <img src={logoUrl} alt="Shop Logo" className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold shrink-0">
                    <Store className="w-4.5 h-4.5" />
                  </div>
                )}
                <span className="font-bold text-sm text-white truncate">{shopName} Admin</span>
              </div>
              <button 
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Nav List */}
            <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-left cursor-pointer ${
                      isActive 
                        ? 'bg-indigo-600 text-white font-bold' 
                        : 'hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4.5 h-4.5 shrink-0" />
                    <span className="text-xs">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Footer */}
            <div className="p-4 border-t border-slate-800 bg-slate-950/40 text-center text-[10px] text-slate-500 font-bold uppercase tracking-wider">
              แผงบริหารหลังบ้าน 2026
            </div>
          </div>
          {/* Backdrop Click Closes Menu */}
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)}></div>
        </div>
      )}
    </div>
  );
}

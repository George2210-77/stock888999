import React, { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { ShopSettings, AuthorizedUser } from '../types';
import { useShop } from '../context/ShopContext';
import { compressImage } from '../utils/imageCompressor';
import { 
  Settings, 
  Check, 
  RefreshCw, 
  HelpCircle, 
  QrCode, 
  DollarSign, 
  BookOpen, 
  Store,
  Bell,
  Send,
  Info,
  Users,
  UserPlus,
  Trash2,
  Shield,
  Lock
} from 'lucide-react';

export default function SettingsManager() {
  const { getShopDoc, updateAuthorizedEmails, role, shop, shopId } = useShop();
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form states
  const [shopName, setShopName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [promptPayId, setPromptPayId] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNo, setBankAccountNo] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [billTemplate, setBillTemplate] = useState('');
  const [shippingFeeDefault, setShippingFeeDefault] = useState<number>(40);
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(5);

  // Team Member states
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<'Admin' | 'Staff'>('Staff');

  useEffect(() => {
    if (!shopId) return;

    // Read live settings from Firestore scoped to shop
    const unsubscribe = onSnapshot(getShopDoc('settings', 'shop_settings'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as ShopSettings;
        setSettings(data);
        setShopName(data.shopName);
        setLogoUrl(data.logoUrl || '');
        setPromptPayId(data.promptPayId);
        setBankName(data.bankName);
        setBankAccountNo(data.bankAccountNo);
        setBankAccountName(data.bankAccountName);
        setBillTemplate(data.billTemplate);
        setShippingFeeDefault(data.shippingFeeDefault);
        setLowStockThreshold(data.lowStockThreshold !== undefined ? data.lowStockThreshold : 5);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, [shopId]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 300, 0.8);
      setLogoUrl(compressed);
    } catch (err) {
      console.error("Error uploading logo:", err);
      alert("เกิดข้อผิดพลาดในการอัปโหลดรูปโลโก้");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const updatedData: ShopSettings = {
      shopName,
      promptPayId: promptPayId.trim().replace(/\s/g, ''),
      bankName,
      bankAccountNo,
      bankAccountName,
      billTemplate,
      shippingFeeDefault: Number(shippingFeeDefault),
      logoUrl,
      lowStockThreshold: Number(lowStockThreshold)
    };

    try {
      await setDoc(getShopDoc('settings', 'shop_settings'), updatedData);
      alert("⚙️ บันทึกการตั้งค่าร้านค้าสำเร็จ!");
    } catch (err) {
      console.error("Error saving settings:", err);
      alert("เกิดข้อผิดพลาดในการบันทึกการตั้งค่า");
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role !== 'owner') {
      alert("เฉพาะเจ้าของร้านเท่านั้นที่มีสิทธิ์เพิ่มสมาชิก");
      return;
    }
    const emailToInvite = newMemberEmail.trim().toLowerCase();
    if (!emailToInvite) return;

    if (shop?.ownerEmail.toLowerCase() === emailToInvite) {
      alert("อีเมลนี้เป็นของเจ้าของร้านอยู่แล้ว");
      return;
    }

    const currentMembers = shop?.authorizedEmails || [];
    if (currentMembers.some(m => m.email.toLowerCase() === emailToInvite)) {
      alert("อีเมลนี้ได้รับอนุญาตอยู่แล้ว");
      return;
    }

    const updatedMembers: AuthorizedUser[] = [
      ...currentMembers,
      { email: emailToInvite, role: newMemberRole }
    ];

    try {
      await updateAuthorizedEmails(updatedMembers);
      setNewMemberEmail('');
      alert("🎉 เพิ่มสิทธิ์การเข้าใช้งานให้อีเมลสำเร็จ!");
    } catch (err) {
      alert("เกิดข้อผิดพลาดในการอัปเดตสิทธิ์");
    }
  };

  const handleRemoveMember = async (emailToRemove: string) => {
    if (role !== 'owner') {
      alert("เฉพาะเจ้าของร้านเท่านั้นที่มีสิทธิ์ลบสมาชิก");
      return;
    }
    if (!window.confirm(`คุณแน่ใจหรือไม่ว่าต้องการยกเลิกสิทธิ์การเข้าใช้งานของ ${emailToRemove}?`)) {
      return;
    }

    const currentMembers = shop?.authorizedEmails || [];
    const updatedMembers = currentMembers.filter(m => m.email.toLowerCase() !== emailToRemove.toLowerCase());

    try {
      await updateAuthorizedEmails(updatedMembers);
      alert("🗑️ ยกเลิกสิทธิ์สำเร็จ!");
    } catch (err) {
      alert("เกิดข้อผิดพลาดในการอัปเดตสิทธิ์");
    }
  };

  const resetTemplateToDefault = () => {
    if (window.confirm("คุณต้องการคืนค่าเทมเพลตใบสรุปบิล เป็นค่าเริ่มต้นจากระบบใช่หรือไม่?")) {
      setBillTemplate("✨ ยอดสรุปคำสั่งซื้อจาก Chic & Cozy ✨\n\n📌 รายการสินค้า:\n{items}\n\n💵 ยอดรวมทั้งหมด: {total} บาท (ค่าส่ง {shipping} บาท)\n\n-----------------------------\n🏦 ช่องทางการชำระเงิน (สแกน PromptPay QR Code หรือโอนบัญชี)\nธนาคาร: {bankName}\nเลขบัญชี: {bankAccountNo}\nชื่อบัญชี: {bankAccountName}\n\nเมื่อโอนแล้ว รบกวนส่งสลิปพร้อมแจ้งชื่อ-ที่อยู่ และเบอร์โทรสำหรับจัดส่งได้เลยนะคะ ขอบคุณมากค่ะ 💕");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" id="settings-manager-view">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          <Settings className="w-5 h-5 text-indigo-500" />
          ตั้งค่าหลังบ้านร้านค้า (Merchant Settings)
        </h2>
        <p className="text-sm text-gray-500">กรอกข้อมูลบัญชีธนาคาร พร้อมเพย์ และข้อความสรุปบิลเพื่อใช้งานในระบบออเดอร์แชท</p>
      </div>

      <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form: Bank accounts and Shop name */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 lg:col-span-6 space-y-4">
          <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider border-b pb-2 mb-2 flex items-center gap-1.5">
            <Store className="w-4 h-4 text-indigo-500" /> ข้อมูลทั่วไปและช่องทางการเงิน
          </h3>

          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ชื่อร้านค้า (Shop Name) *</label>
            <input 
              type="text" 
              required
              placeholder="Chic & Cozy เสื้อผ้าแฟชั่นเกาหลี"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-semibold"
            />
          </div>

          {/* Logo Upload */}
          <div className="border border-slate-100 rounded-xl p-4 bg-slate-50/50">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">โลโก้ร้านค้า (Shop Logo)</label>
            <div className="flex items-center gap-4">
              {logoUrl ? (
                <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-white flex items-center justify-center shrink-0">
                  <img src={logoUrl} alt="Shop Logo" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setLogoUrl('')}
                    className="absolute inset-0 bg-black/60 opacity-0 hover:opacity-100 flex items-center justify-center text-white text-xs transition-opacity font-bold"
                  >
                    ลบรูป
                  </button>
                </div>
              ) : (
                <div className="w-16 h-16 rounded-xl border-2 border-dashed border-slate-300 bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                  <Store className="w-6 h-6" />
                </div>
              )}
              <div className="flex-1">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                  id="shop-logo-upload"
                />
                <label
                  htmlFor="shop-logo-upload"
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 hover:border-indigo-500 rounded-lg text-xs font-bold text-gray-700 hover:text-indigo-600 cursor-pointer shadow-xs transition-all"
                >
                  เลือกรูปโลโก้
                </label>
                <p className="text-[10px] text-gray-400 mt-1">แนะนำรูปทรงสี่เหลี่ยมจัตุรัส ไฟล์ภาพ PNG หรือ JPG ขนาดไม่เกิน 1MB</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ค่าจัดส่งด่วนเริ่มต้น (บาท)</label>
              <input 
                type="number" 
                min={0}
                required
                placeholder="40"
                value={shippingFeeDefault}
                onChange={(e) => setShippingFeeDefault(Number(e.target.value))}
                className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-bold"
              />
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <span>พร้อมเพย์เบอร์โทร/เลขบัตร *</span>
                <HelpCircle className="w-3.5 h-3.5 text-gray-400 cursor-help" title="ใช้เพื่อเจน QR Code สแกนจ่ายเงินด่วนอัตโนมัติ" />
              </label>
              <input 
                type="text" 
                required
                placeholder="0897654321 หรือ 1234567890123"
                value={promptPayId}
                onChange={(e) => setPromptPayId(e.target.value)}
                className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-mono font-bold"
              />
            </div>
          </div>

          <div className="space-y-4 pt-3 border-t border-slate-50">
            <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1">
              <QrCode className="w-4 h-4 text-indigo-500" /> ข้อมูลบัญชีธนาคาร (ทางเลือกสำหรับโอนเงินปกติ)
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ชื่อธนาคาร</label>
                <input 
                  type="text" 
                  placeholder="เช่น กสิกรไทย"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-xs px-3 py-2.5 rounded-xl focus:outline-hidden font-medium"
                />
              </div>
              
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">เลขที่บัญชีธนาคาร</label>
                <input 
                  type="text" 
                  placeholder="เช่น 123-4-56789-0"
                  value={bankAccountNo}
                  onChange={(e) => setBankAccountNo(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-xs px-3 py-2.5 rounded-xl focus:outline-hidden font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ชื่อเจ้าของบัญชี (Account Holder)</label>
              <input 
                type="text" 
                placeholder="เช่น นางสาวสมหญิง รักดี"
                value={bankAccountName}
                onChange={(e) => setBankAccountName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-xs px-3.5 py-2.5 rounded-xl focus:outline-hidden font-semibold"
              />
            </div>
          </div>

          {/* Stock Low Alerts */}
          <div className="space-y-4 pt-3 border-t border-slate-50">
            <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-rose-500" /> แจ้งเตือนสต็อกสินค้าต่ำ (Low Stock Alert)
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <span>เกณฑ์สต็อกต่ำ (ชิ้น)</span>
                  <HelpCircle className="w-3.5 h-3.5 text-gray-400 cursor-help" title="ระบบจะแสดงสัญลักษณ์สต็อกต่ำเมื่อจำนวนสินค้าเหลือต่ำกว่าเกณฑ์นี้" />
                </label>
                <input 
                  type="number" 
                  min={1}
                  required
                  placeholder="5"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-100 text-gray-900 text-sm px-3.5 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-bold"
                />
              </div>

              <div className="flex items-center text-[11px] text-gray-500 bg-slate-50/50 p-3 rounded-xl border border-dashed border-slate-200">
                <span>
                  <strong>การแจ้งเตือนภายในแอป:</strong><br/>
                  เมื่อสต็อกสินค้าของแบบและสี/ไซส์นั้นเหลือเท่ากับหรือน้อยกว่าเกณฑ์นี้ ระบบจะแสดงแถบเตือนสีแดงในหน้าหลัก แดชบอร์ด และหน้าสรุปบิลคำสั่งซื้อทันทีเพื่อป้องกันสต็อกขาด
                </span>
              </div>
            </div>
          </div>

          <button 
            type="submit"
            disabled={saving}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-450 text-white font-bold text-sm rounded-xl cursor-pointer shadow-xs hover:shadow-md transition-all flex items-center justify-center gap-1.5"
          >
            {saving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                กำลังบันทึกการตั้งค่า...
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                บันทึกการตั้งค่าร้านค้าทั้งหมด
              </>
            )}
          </button>
        </div>

        {/* Right Form: Custom Template design */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 lg:col-span-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b pb-2 mb-2">
              <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-indigo-500" /> เทมเพลตข้อความเปิดบิลแชท (Bill Template)
              </h3>
              <button 
                type="button"
                onClick={resetTemplateToDefault}
                className="text-xs text-indigo-600 font-bold hover:underline cursor-pointer"
              >
                คืนค่าเริ่มต้น
              </button>
            </div>

            <p className="text-[11px] text-gray-400 leading-normal bg-slate-50 p-2.5 rounded-lg border border-dashed border-slate-100">
              📌 <span className="font-bold text-slate-600">คู่มือสัญลักษณ์คีย์เวิร์ดดึงข้อมูลอัตโนมัติ:</span><br/>
              • <span className="font-semibold text-indigo-600">{`{items}`}</span> = ดึงสินค้าที่ลูกค้าสั่งซื้อพร้อมสี/ไซส์และราคารายชิ้น<br/>
              • <span className="font-semibold text-indigo-600">{`{total}`}</span> = ดึงยอดเงินสุทธิที่ลูกค้าต้องชำระ (บวกค่าส่ง หักส่วนลด)<br/>
              • <span className="font-semibold text-indigo-600">{`{shipping}`}</span> = แสดงค่าจัดส่งพัสดุในบิลนั้น<br/>
              • <span className="font-semibold text-indigo-600">{`{bankName}`}</span>, <span className="font-semibold text-indigo-600">{`{bankAccountNo}`}</span>, <span className="font-semibold text-indigo-600">{`{bankAccountName}`}</span> = ดึงข้อมูลธนาคารที่คุณกรอกด้านซ้ายไปใส่ข้อความ
            </p>

            <div>
              <textarea 
                rows={13}
                value={billTemplate}
                onChange={(e) => setBillTemplate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-100 focus:bg-white text-xs font-mono font-medium p-3.5 rounded-xl text-slate-700 leading-normal"
              />
            </div>
          </div>

          <div className="text-[10px] text-gray-400 mt-4 leading-normal bg-indigo-50/50 p-3 rounded-lg border border-indigo-100/50 text-center font-medium">
            💡 ระบบหลังบ้านจะนำเทมเพลตนี้ไปประกอบยอดขาย รายชิ้น และข้อมูลธนาคารของคุณ เพื่อสร้างคำโคลนนิ่งสำหรับการเปิดบิลใน 1 คลิก ทันที!
          </div>
        </div>
      </form>

      {/* Team Members Section */}
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-100 space-y-6 mt-6">
        <div>
          <h3 className="text-md font-bold text-gray-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-500" />
            รายชื่อพนักงานและแอดมินที่มีสิทธิ์เข้าถึง (Store Access Control)
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            พนักงานที่จะได้รับสิทธิ์ดูแลร้านค้า จะต้องลงชื่อเข้าใช้ด้วย Google (Gmail) ตรงกับที่เจ้าของร้านเพิ่มไว้ด้านล่างนี้
          </p>
        </div>

        {role === 'owner' ? (
          <form onSubmit={handleAddMember} className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-slate-50 p-4 rounded-xl border border-dashed border-slate-200">
            <div className="md:col-span-6">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">อีเมลผู้ใช้งาน (Gmail) *</label>
              <input 
                type="email" 
                required
                placeholder="example@gmail.com"
                value={newMemberEmail}
                onChange={(e) => setNewMemberEmail(e.target.value)}
                className="w-full bg-white border border-slate-200 text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-semibold"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">บทบาทสิทธิ์การใช้งาน (Role)</label>
              <select
                value={newMemberRole}
                onChange={(e) => setNewMemberRole(e.target.value as 'Admin' | 'Staff')}
                className="w-full bg-white border border-slate-200 text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-semibold"
              >
                <option value="Staff">Staff (พนักงานคลังสินค้า/จัดการออเดอร์)</option>
                <option value="Admin">Admin (ผู้จัดการร้านค้าดูแลการเงินได้)</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-end">
              <button 
                type="submit"
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl cursor-pointer shadow-xs transition-all flex items-center justify-center gap-1.5 h-[44px]"
              >
                <UserPlus className="w-4 h-4" />
                เพิ่มสมาชิก
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-center gap-2 bg-amber-50 text-amber-800 text-xs px-4 py-3 rounded-xl border border-amber-200 font-medium">
            <Lock className="w-4 h-4 text-amber-600" />
            <span>เฉพาะเจ้าของร้าน (Owner) เท่านั้นที่มีสิทธิ์จัดการสิทธิ์การเข้าถึงและเพิ่มรายชื่ออีเมลพนักงานใหม่ได้</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-500">
            <thead className="text-gray-700 uppercase bg-slate-50 rounded-lg">
              <tr>
                <th className="px-4 py-3.5 rounded-l-lg">อีเมลพนักงาน (Email Address)</th>
                <th className="px-4 py-3.5">สิทธิ์การใช้งาน (Role)</th>
                <th className="px-4 py-3.5 text-right rounded-r-lg">การจัดการ (Actions)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* Owner always shown first */}
              <tr className="hover:bg-slate-50/50">
                <td className="px-4 py-3.5 font-semibold text-gray-900">
                  {shop?.ownerEmail} <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md font-bold ml-1.5">เจ้าของร้าน (Owner)</span>
                </td>
                <td className="px-4 py-3.5 font-medium text-indigo-600">Owner</td>
                <td className="px-4 py-3.5 text-right font-medium text-gray-400 text-[11px] italic">ระบบหลัก</td>
              </tr>

              {/* Authorized Emails list */}
              {shop?.authorizedEmails && shop.authorizedEmails.length > 0 ? (
                shop.authorizedEmails.map((member) => (
                  <tr key={member.email} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3.5 font-medium text-gray-800">{member.email}</td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        member.role === 'Admin' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-blue-50 text-blue-700 border border-blue-100'
                      }`}>
                        <Shield className="w-3 h-3" />
                        {member.role}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {role === 'owner' ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.email)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-700 rounded-lg font-bold transition-all text-[11px] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          ยกเลิกสิทธิ์
                        </button>
                      ) : (
                        <span className="text-gray-400 italic text-[11px]">ไม่มีสิทธิ์จัดการ</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-gray-400 font-medium">
                    ยังไม่มีพนักงานหรือแอดมินคนอื่นๆ ได้รับสิทธิ์เข้าถึงร้านค้านี้
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

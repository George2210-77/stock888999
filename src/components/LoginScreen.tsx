import React, { useState } from 'react';
import { useShop } from '../context/ShopContext';
import { 
  Store, 
  Sparkles, 
  PlusCircle, 
  LogIn, 
  LogOut, 
  Copy, 
  Check, 
  HelpCircle, 
  ArrowRight,
  UserCheck,
  Building,
  ShieldCheck
} from 'lucide-react';

export default function LoginScreen() {
  const { user, loginWithGoogle, logout, createShop } = useShop();
  const [newShopName, setNewShopName] = useState('');
  const [copied, setCopied] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateShopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopName.trim()) {
      alert("กรุณากรอกชื่อร้านค้าของคุณ");
      return;
    }
    setIsCreating(true);
    try {
      await createShop(newShopName.trim());
    } catch (err) {
      alert("เกิดข้อผิดพลาดในการสร้างร้านค้า: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsCreating(false);
    }
  };

  const copyEmailToClipboard = () => {
    if (!user?.email) return;
    navigator.clipboard.writeText(user.email);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 relative overflow-hidden" id="auth-screen">
      {/* Background ambient glows */}
      <div className="absolute top-[-20%] left-[-10%] w-[500px] h-[500px] rounded-full bg-indigo-500/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[500px] h-[500px] rounded-full bg-emerald-500/10 blur-[120px] pointer-events-none" />

      {/* Main card wrapper */}
      <div className="w-full max-w-md bg-slate-800/80 border border-slate-700/60 backdrop-blur-xl rounded-3xl p-8 shadow-2xl relative z-10 animate-fade-in flex flex-col gap-6">
        
        {/* Brand / Title Header */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center text-white mx-auto shadow-lg shadow-indigo-500/20">
            <Store className="w-9 h-9" />
          </div>
          <h2 className="text-2xl font-black text-white tracking-wide mt-4">Chic & Cozy Back-office</h2>
          <p className="text-xs text-slate-400 font-semibold uppercase tracking-widest flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" /> ระบบสต็อกและจัดการร้านค้าออนไลน์
          </p>
        </div>

        {/* Phase 1: User is completely anonymous (Not logged in) */}
        {!user ? (
          <div className="space-y-6 pt-2">
            <div className="text-center bg-slate-800/40 p-4 rounded-2xl border border-slate-700/30 text-xs text-slate-300 leading-relaxed">
              <p className="font-bold text-slate-200 mb-1">🎉 ยินดีต้อนรับสู่ระบบร้านค้าอัจฉริยะ!</p>
              1 อีเมลรองรับ 1 ร้านค้าหลัก สามารถเพิ่มพนักงาน สต็อกแบบเสื้อผ้า เจนบิล PromptPay และดูรายงานรายรับ-รายจ่ายได้แบบเรียลไทม์
            </div>

            <button
              onClick={loginWithGoogle}
              className="w-full bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold py-3.5 px-6 rounded-2xl transition-all shadow-lg shadow-indigo-600/30 hover:shadow-indigo-600/40 flex items-center justify-center gap-2.5 cursor-pointer text-sm"
              id="google-signin-btn"
            >
              <LogIn className="w-5 h-5" />
              <span>เข้าสู่ระบบด้วย Google Account</span>
            </button>
            
            <div className="text-center text-[11px] text-slate-500">
              ปลอดภัย ใช้งานง่าย ไม่ต้องจำรหัสผ่านระบบหลังบ้าน
            </div>
          </div>
        ) : (
          /* Phase 2: User is logged in but has NO shop (Not owner & not employee) */
          <div className="space-y-6">
            
            {/* User Identity Banner */}
            <div className="bg-slate-700/30 rounded-2xl p-4 border border-slate-700/50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300 text-xs font-bold shrink-0">
                  {user.displayName?.substring(0, 2).toUpperCase() || 'U'}
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-white block truncate">{user.displayName}</span>
                  <span className="text-[10px] text-slate-400 block truncate">{user.email}</span>
                </div>
              </div>
              <button
                onClick={logout}
                className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-slate-700/60 transition-all cursor-pointer"
                title="ออกจากระบบ"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            {/* Error Instruction for Employees */}
            <div className="bg-amber-950/30 border border-amber-900/40 rounded-2xl p-4 space-y-3">
              <h4 className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4" /> คุณยังไม่มีสิทธิ์เข้าถึงร้านค้าใดๆ ในระบบ
              </h4>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                ระบบหลังบ้านทำงานแบบแยกส่วนตัวร้าน หากคุณเป็น <strong>พนักงาน / แอดมิน</strong> กรุณาคัดลอกอีเมลด้านล่างแจ้งให้ <strong>เจ้าของร้านค้า</strong> ไปเพิ่มสิทธิ์ในหน้าตั้งค่าก่อนนะคะ
              </p>
              
              {/* Copy Email Row */}
              <div className="bg-slate-900 p-2.5 rounded-xl border border-slate-700/50 flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-indigo-300 truncate select-all">{user.email}</span>
                <button
                  onClick={copyEmailToClipboard}
                  className="bg-indigo-600/15 hover:bg-indigo-600/30 text-indigo-400 p-1.5 rounded-lg transition-all border border-indigo-500/20 cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3">
              <hr className="flex-1 border-slate-700/60" />
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">หรือ</span>
              <hr className="flex-1 border-slate-700/60" />
            </div>

            {/* Create New Shop Section for Owners */}
            <div className="bg-slate-800 border border-slate-700 p-5 rounded-2xl space-y-4 shadow-inner">
              <div className="flex items-center gap-2 text-white">
                <Building className="w-4.5 h-4.5 text-indigo-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider">สร้างร้านเสื้อผ้าใหม่ของคุณเอง</h3>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                เริ่มทำธุรกิจร้านเสื้อผ้าออนไลน์วันนี้ ฟรีฟังก์ชันแผงควบคุม, สต็อกไลฟ์สด, เจนบิลสรุปยอด และรายงานสถิติกำไรขาดทุน
              </p>

              <form onSubmit={handleCreateShopSubmit} className="space-y-3">
                <div>
                  <input
                    type="text"
                    placeholder="ระบุชื่อร้านค้าของคุณ เช่น Chic & Cozy"
                    value={newShopName}
                    onChange={(e) => setNewShopName(e.target.value)}
                    disabled={isCreating}
                    className="w-full bg-slate-900 border border-slate-700 text-white text-xs px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium"
                    maxLength={50}
                  />
                </div>
                <button
                  type="submit"
                  disabled={isCreating || !newShopName.trim()}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isCreating ? (
                    <span>กำลังติดตั้งร้านค้า...</span>
                  ) : (
                    <>
                      <span>สร้างร้านค้าเสื้อผ้า</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>

          </div>
        )}

        {/* Outer credit details */}
        <div className="text-center text-[10px] text-slate-600 border-t border-slate-700/30 pt-4 font-medium">
          ระบบความปลอดภัยทำงานร่วมกับ Google Cloud Identity และ Firebase 2026
        </div>
      </div>
    </div>
  );
}

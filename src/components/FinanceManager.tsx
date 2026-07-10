import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  deleteDoc, 
  doc 
} from 'firebase/firestore';
import { compressImage } from '../utils/imageCompressor';
import { 
  CircleDollarSign, 
  TrendingUp, 
  TrendingDown, 
  Plus, 
  Calendar, 
  Trash2, 
  Paperclip, 
  Image as ImageIcon, 
  X, 
  Check, 
  FileText,
  DollarSign
} from 'lucide-react';

import { useShop } from '../context/ShopContext';

interface Transaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  title: string;
  category: string;
  date: string;
  imageUrl?: string;
  createdAt: number;
}

const EXPENSE_CATEGORIES = [
  "ค่าจ้าง/ค่าแรงพนักงาน",
  "อุปกรณ์แพ็คของ/ถุงพลาสติก",
  "ค่าเช่าที่/สถานที่ตั้งร้าน",
  "ค่าขนส่ง/เดินทาง/ไปรษณีย์",
  "ค่าอาหาร/เครื่องดื่ม/น้ำดื่ม",
  "ค่าโฆษณา/การตลาด",
  "อื่นๆ"
];

const INCOME_CATEGORIES = [
  "รายรับจากการขายสินค้า",
  "ค่าบริการ/ขนส่งสินค้า",
  "รายรับอื่นๆ"
];

export default function FinanceManager() {
  const { getShopCollection, getShopDoc, shopId } = useShop();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  
  // New transaction entry form states
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().substring(0, 10));
  const [fileBase64, setFileBase64] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  // Filter & Search states
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState<'All' | 'income' | 'expense'>('All');

  // Selected slip attachment for the modal pop-up
  const [viewingAttachment, setViewingAttachment] = useState<string | null>(null);

  // Read transactions from Firestore
  useEffect(() => {
    if (!shopId) return;

    const unsubscribe = onSnapshot(getShopCollection('transactions'), (snapshot) => {
      const list: Transaction[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Transaction);
      });
      // Sort by transaction date descending, then createdAt descending
      setTransactions(list.sort((a, b) => {
        const dateCompare = b.date.localeCompare(a.date);
        if (dateCompare !== 0) return dateCompare;
        return b.createdAt - a.createdAt;
      }));
      setLoading(false);
    });

    return unsubscribe;
  }, [shopId]);


  // Sync category dropdown default when type toggles
  useEffect(() => {
    if (type === 'income') {
      setCategory(INCOME_CATEGORIES[0]);
    } else {
      setCategory(EXPENSE_CATEGORIES[0]);
    }
  }, [type]);

  // Handle local image file loading
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const compressed = await compressImage(file, 800, 0.7);
      setFileBase64(compressed);
    } catch (err) {
      console.error("Image compression error:", err);
      alert("เกิดข้อผิดพลาดในการบีบอัดรูปภาพ: " + (err instanceof Error ? err.message : String(err)));
    }
  };

  // Save transaction to Firestore
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      alert("กรุณากรอกชื่อรายการ");
      return;
    }
    const parsedAmount = Number(amount);
    if (!amount || isNaN(parsedAmount) || parsedAmount <= 0) {
      alert("กรุณากรอกจำนวนเงินให้ถูกต้อง (ต้องมากกว่า 0)");
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        type,
        title: title.trim(),
        category,
        amount: parsedAmount,
        date,
        imageUrl: fileBase64 || '',
        createdAt: Date.now()
      };

      await addDoc(getShopCollection('transactions'), payload);

      // Reset form fields
      setTitle('');
      setAmount('');
      setFileBase64('');
      setDate(new Date().toISOString().substring(0, 10));
      alert("📝 บันทึกรายการรายรับ-รายจ่ายเรียบร้อยแล้ว!");
    } catch (err) {
      console.error("Error creating transaction:", err);
      alert("เกิดข้อผิดพลาดในการบันทึกรายการ");
    } finally {
      setIsSaving(false);
    }
  };

  // Delete transaction record
  const handleDelete = async (id: string) => {
    if (!window.confirm("คุณต้องการลบรายการบัญชีนี้ใช่หรือไม่? (การกระทำนี้ไม่สามารถย้อนกลับได้)")) return;
    try {
      await deleteDoc(getShopDoc('transactions', id));
      alert("ลบรายการเรียบร้อยแล้ว");
    } catch (err) {
      console.error("Error deleting transaction:", err);
      alert("เกิดข้อผิดพลาดในการลบรายการ");
    }
  };

  // Accounting Summary stats
  const totalIncome = transactions
    .filter(t => t.type === 'income')
    .reduce((acc, curr) => acc + curr.amount, 0);

  const totalExpense = transactions
    .filter(t => t.type === 'expense')
    .reduce((acc, curr) => acc + curr.amount, 0);

  const netBalance = totalIncome - totalExpense;

  // Formatting currency helper
  const formatTHB = (value: number) => {
    return new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0 }).format(value);
  };

  // Filters application
  const filteredTransactions = transactions.filter(t => {
    const matchesType = typeFilter === 'All' || t.type === typeFilter;
    const matchesCategory = categoryFilter === 'All' || t.category === categoryFilter;
    return matchesType && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* Title Header Card */}
      <div className="bg-slate-900 rounded-3xl p-6 lg:p-8 text-white relative overflow-hidden shadow-xl shadow-slate-100">
        <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl -mr-16 -mt-16"></div>
        <div className="relative z-10 max-w-2xl space-y-3">
          <span className="text-[10px] uppercase font-bold tracking-widest bg-emerald-500/30 px-3 py-1 rounded-full text-emerald-200">
            Bookkeeping & Expenses
          </span>
          <h2 className="text-xl lg:text-2xl font-black tracking-tight">
            บัญชีรายรับ - รายจ่ายหมวดหมู่อื่นๆ
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed font-medium">
            บันทึกการรับจ่ายอื่นๆ ที่นอกเหนือจากการขายสินค้าหน้าร้านโดยอัตโนมัติ (เช่น ค่าแรงพนักงาน, ถุงกระดาษใส่พัสดุ, ค่าเช่าร้าน, ค่าอาหารสวัสดิการ) 
            เพื่อสรุปงบกำไรสุทธิและรักษาสภาพคล่องทางการเงินให้แม่นยำ
          </p>
        </div>
      </div>

      {/* Accounting Summary Dashboard Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Total Earnings */}
        <div className="bg-white p-5 rounded-2xl border border-emerald-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">รายรับอื่นๆ รวม</span>
            <span className="text-xl font-black text-emerald-600">{formatTHB(totalIncome)}</span>
          </div>
        </div>

        {/* Total Expenses */}
        <div className="bg-white p-5 rounded-2xl border border-rose-100 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600 shrink-0">
            <TrendingDown className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">รายจ่ายเบ็ดเตล็ดรวม</span>
            <span className="text-xl font-black text-rose-600">{formatTHB(totalExpense)}</span>
          </div>
        </div>

        {/* Net Profit Balance */}
        <div className={`p-5 rounded-2xl border shadow-xs flex items-center gap-4 ${netBalance >= 0 ? 'bg-indigo-50/20 border-indigo-100' : 'bg-amber-50/20 border-amber-100'}`}>
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${netBalance >= 0 ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-100 text-amber-700'}`}>
            <CircleDollarSign className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">กำไร/ดุลบัญชีสุทธิ</span>
            <span className={`text-xl font-black ${netBalance >= 0 ? 'text-indigo-600' : 'text-amber-600'}`}>
              {formatTHB(netBalance)}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Side: Addition Entry Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-4 bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
            <Plus className="w-4.5 h-4.5 text-indigo-600" /> เพิ่มรายการรับ-จ่ายใหม่
          </h3>

          {/* Type Selector Toggle */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">ประเภทรายการ</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('expense')}
                className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border text-center ${
                  type === 'expense' 
                    ? 'bg-rose-50 border-rose-200 text-rose-700 shadow-xs' 
                    : 'bg-white border-slate-100 hover:bg-slate-50 text-gray-500'
                }`}
              >
                🔴 รายจ่าย (-)
              </button>
              <button
                type="button"
                onClick={() => setType('income')}
                className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border text-center ${
                  type === 'income' 
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 shadow-xs' 
                    : 'bg-white border-slate-100 hover:bg-slate-50 text-gray-500'
                }`}
              >
                🟢 รายรับ (+)
              </button>
            </div>
          </div>

          {/* Form fields */}
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">ชื่อรายการ (เช่น ค่าถุง, ค่าจ้างพนักงานพาร์ทไทม์)</label>
              <input
                type="text"
                placeholder="พิมพ์ชื่ออธิบายสั้นๆ..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-xs px-3 py-2.5 rounded-xl focus:outline-hidden font-medium text-gray-800"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">หมวดหมู่รายการ</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-xs px-3 py-2.5 rounded-xl focus:outline-hidden font-semibold text-gray-800"
              >
                {type === 'expense' ? (
                  EXPENSE_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)
                ) : (
                  INCOME_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">จำนวนเงิน (บาท)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-xs px-3 py-2.5 rounded-xl focus:outline-hidden font-bold text-gray-900"
                  required
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">วันที่ทำรายการ</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-xs px-3 py-2.5 rounded-xl focus:outline-hidden font-semibold text-gray-800"
                  required
                />
              </div>
            </div>

            {/* Receipt Attachment Image Selector */}
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">แนบรูปภาพสลิป / ใบเสร็จรับเงิน</label>
              {fileBase64 ? (
                <div className="space-y-2">
                  <div className="relative aspect-video rounded-xl overflow-hidden border bg-slate-100">
                    <img src={fileBase64} alt="Attachment receipt" className="w-full h-full object-contain" />
                    <button
                      type="button"
                      onClick={() => setFileBase64('')}
                      className="absolute top-2 right-2 p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-full cursor-pointer shadow-xs"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[10px] text-emerald-600 font-bold text-center flex items-center justify-center gap-1">
                    <Check className="w-3.5 h-3.5" /> แนบภาพหลักฐานเรียบร้อย
                  </p>
                </div>
              ) : (
                <label className="border border-dashed border-gray-200 hover:border-indigo-400 rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all bg-slate-50 hover:bg-indigo-50/10">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <ImageIcon className="w-6 h-6 text-gray-400 mb-1" />
                  <span className="text-xs font-bold text-slate-700">คลิกอัพโหลดภาพหลักฐาน</span>
                  <span className="text-[9px] text-gray-400 mt-0.5">พนักงานแนบใบสลิปเพื่อตรวจสอบย้อนหลัง</span>
                </label>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer transition-all flex items-center justify-center gap-1"
          >
            {isSaving ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <>
                <Check className="w-4 h-4" /> บันทึกรายการลงระบบ
              </>
            )}
          </button>
        </form>

        {/* Right Side: Ledger Transactions Table */}
        <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
              <FileText className="w-4.5 h-4.5 text-indigo-600" /> ประวัติบัญชีแยกประเภท
            </h3>
            
            {/* Filter selectors */}
            <div className="flex gap-2.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as any)}
                className="bg-slate-50 border border-slate-200 text-[11px] px-2.5 py-1.5 rounded-lg focus:outline-hidden font-bold text-slate-600"
              >
                <option value="All">ทุกประเภท</option>
                <option value="income">เฉพาะรายรับ</option>
                <option value="expense">เฉพาะรายจ่าย</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-gray-100 text-slate-500 uppercase font-bold text-[10px]">
                  <th className="py-3 px-3">วันทำรายการ</th>
                  <th className="py-3 px-3">หมวดหมู่</th>
                  <th className="py-3 px-3">รายละเอียดชื่อรายการ</th>
                  <th className="py-3 px-3 text-center">สลิป/หลักฐาน</th>
                  <th className="py-3 px-3 text-right">จำนวนเงิน</th>
                  <th className="py-3 px-3 text-center">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-gray-400">กำลังโหลดรายการ...</td>
                  </tr>
                ) : filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-gray-400 font-medium">ยังไม่มีรายการบันทึกบัญชีแยกตามประเภทที่กรอง</td>
                  </tr>
                ) : (
                  filteredTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/50 transition-all font-medium text-gray-700">
                      <td className="py-3 px-3 font-mono font-bold whitespace-nowrap">
                        {new Date(t.date).toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="py-3 px-3">
                        <span className="bg-slate-100 px-2 py-0.5 rounded-md font-bold text-slate-600 text-[10px] inline-block whitespace-nowrap">
                          {t.category}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-slate-900">{t.title}</p>
                      </td>
                      <td className="py-3 px-3 text-center">
                        {t.imageUrl ? (
                          <button
                            type="button"
                            onClick={() => setViewingAttachment(t.imageUrl || null)}
                            className="inline-flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold px-2 py-1 rounded-md text-[10px] cursor-pointer transition-all"
                          >
                            <Paperclip className="w-3 h-3" /> ดูเอกสารแนบ
                          </button>
                        ) : (
                          <span className="text-gray-300">-</span>
                        )}
                      </td>
                      <td className={`py-3 px-3 text-right font-bold text-sm whitespace-nowrap ${t.type === 'income' ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {t.type === 'income' ? '+' : '-'}{formatTHB(t.amount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleDelete(t.id)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer transition-all inline-block"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Pop-up Image Viewer Modal for Receipt/Slip attachment */}
      {viewingAttachment && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 bg-slate-50 border-b flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-indigo-600" /> รูปภาพสลิปหลักฐานแนบ
              </h4>
              <button
                onClick={() => setViewingAttachment(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center min-h-[300px]">
              <img src={viewingAttachment} alt="Full Receipt attachment" className="max-w-full max-h-[70vh] object-contain rounded-lg border shadow-sm" />
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t text-center">
              <button
                onClick={() => setViewingAttachment(null)}
                className="px-4 py-1.5 bg-slate-800 text-white font-bold text-xs rounded-lg hover:bg-slate-900 cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

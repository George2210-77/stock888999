import React, { useState, useEffect } from 'react';
import { 
  collection, 
  onSnapshot, 
  doc, 
  updateDoc 
} from 'firebase/firestore';
import { db } from '../firebase';
import { Customer } from '../types';
import { 
  Search, 
  Users, 
  User, 
  Phone, 
  MapPin, 
  Eye, 
  ShoppingBag, 
  DollarSign, 
  ClipboardList, 
  X, 
  Check, 
  Calendar 
} from 'lucide-react';

import { useShop } from '../context/ShopContext';

export default function CustomerManager() {
  const { getShopCollection, getShopDoc, shopId } = useShop();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Selected customer for modal
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [customerNotes, setCustomerNotes] = useState('');

  useEffect(() => {
    if (!shopId) return;

    const unsubscribe = onSnapshot(getShopCollection('customers'), (snapshot) => {
      const customersData: Customer[] = [];
      snapshot.forEach((doc) => {
        customersData.push({ id: doc.id, ...doc.data() } as Customer);
      });
      // Sort by last order or total spent
      setCustomers(customersData.sort((a, b) => b.totalSpent - a.totalSpent));
      setLoading(false);
    });

    return unsubscribe;
  }, [shopId]);

  const handleOpenNotesModal = (c: Customer) => {
    setSelectedCustomer(c);
    setCustomerNotes(c.notes || '');
    setIsModalOpen(true);
  };

  const handleSaveNotes = async () => {
    if (!selectedCustomer) return;
    try {
      await updateDoc(getShopDoc('customers', selectedCustomer.id), {
        notes: customerNotes
      });

      setSelectedCustomer({ ...selectedCustomer, notes: customerNotes });
      alert("📝 บันทึกข้อมูลโน้ตประวัติลูกค้าสำเร็จ!");
    } catch (err) {
      console.error("Error saving customer notes:", err);
    }
  };

  const filteredCustomers = customers.filter(c => {
    return c.name.toLowerCase().includes(search.toLowerCase()) || 
           c.social.toLowerCase().includes(search.toLowerCase()) || 
           c.phone.includes(search);
  });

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
    <div className="space-y-6" id="customer-manager-view">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-900">ฐานข้อมูลลูกค้าและประวัติการซื้อ (Customer Profiles)</h2>
        <p className="text-sm text-gray-500">ตรวจสอบที่อยู่ เบอร์โทร ยอดซื้อสะสม และจดบันทึกนิสัย/ไซส์โปรดของลูกค้า</p>
      </div>

      {/* Search Filter */}
      <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-100 max-w-md">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input 
            type="text" 
            placeholder="ค้นหาลูกค้าด้วย ชื่อ, เบอร์โทร, ชื่อแอคเคานท์เฟส..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-gray-50 text-gray-900 placeholder-gray-400 pl-10 pr-4 py-2 rounded-xl text-sm border border-gray-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all"
          />
        </div>
      </div>

      {/* Grid List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredCustomers.length === 0 ? (
          <div className="col-span-full bg-white py-12 text-center text-gray-400 text-sm rounded-2xl border border-gray-100">
            <Users className="w-12 h-12 text-gray-200 mx-auto mb-2" />
            ไม่พบรายชื่อลูกค้าที่ค้นหา
          </div>
        ) : (
          filteredCustomers.map((c) => {
            return (
              <div key={c.id} className="bg-white rounded-2xl p-5 border border-gray-100 shadow-xs flex flex-col justify-between hover:shadow-md transition-all">
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold text-sm">
                      {c.name.substring(0, 2).replace("คุณ", "") || "C"}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-gray-900 truncate">{c.name}</h4>
                      <span className="font-mono text-xs font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md mt-0.5 inline-block">{c.social}</span>
                    </div>
                  </div>

                  <div className="text-xs space-y-1.5 text-gray-500 font-medium">
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-gray-400" /> เบอร์โทร: <span className="font-mono text-gray-800">{c.phone}</span>
                    </p>
                    <p className="flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" /> 
                      <span className="truncate" title={c.address}>ที่อยู่หลัก: {c.address}</span>
                    </p>
                  </div>

                  {c.notes && (
                    <div className="bg-amber-50 text-amber-800 p-2.5 rounded-xl text-xs font-medium border border-amber-100">
                      💡 โน้ต: {c.notes}
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-50 pt-4 mt-4 flex items-center justify-between text-xs">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="text-gray-400 block font-semibold text-[10px] uppercase">ยอดซื้อรวม</span>
                      <span className="font-bold text-indigo-600 text-sm">{formatTHB(c.totalSpent)}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block font-semibold text-[10px] uppercase">จำนวนสั่งซื้อ</span>
                      <span className="font-bold text-gray-900 text-sm">{c.totalOrders} ครั้ง</span>
                    </div>
                  </div>

                  <button 
                    onClick={() => handleOpenNotesModal(c)}
                    className="px-3 py-2 bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-bold rounded-lg transition-all cursor-pointer"
                  >
                    ดูและจดโน้ต
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Customer Detail & Notes Modal */}
      {isModalOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md border border-gray-100 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-slate-50 px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-600" /> ข้อมูลประวัติ และเขียนโน้ตลูกค้า
              </h3>
              <button 
                onClick={() => {
                  setIsModalOpen(false);
                  setSelectedCustomer(null);
                }}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5 text-xs text-gray-700 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                <p className="text-sm font-bold text-gray-900">{selectedCustomer.name}</p>
                <p>เฟสบุ๊ค/ไอจีแชท: <span className="font-semibold text-indigo-600 font-mono">{selectedCustomer.social}</span></p>
                <p>เบอร์ติดต่อ: <span className="font-semibold font-mono">{selectedCustomer.phone}</span></p>
                <p>ที่อยู่จัดส่งสินค้า: <span className="text-slate-600">{selectedCustomer.address}</span></p>
                <p className="flex items-center gap-1 text-slate-400 text-[10px] pt-1.5 border-t border-slate-200">
                  <Calendar className="w-3.5 h-3.5" /> สั่งซื้อล่าสุด: {new Date(selectedCustomer.lastOrderAt).toLocaleDateString('th-TH')}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">เขียนโน้ตประวัติ (เช่น ขนาดไซส์ที่พึงพอใจ, รายการสีที่ชอบ, สไตล์ประจำตัว)</label>
                <textarea 
                  rows={4}
                  placeholder="เช่น สัดส่วน อก 34 เอว 26 สะโพก 36 ชอบใส่แบบคอกลมสีดำเป็นพิเศษ..."
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all"
                />
              </div>
            </div>

            <div className="bg-gray-50 px-5 py-4 border-t border-gray-100 flex items-center justify-end gap-2">
              <button 
                onClick={() => {
                  setIsModalOpen(false);
                  setSelectedCustomer(null);
                }}
                className="px-4 py-2 bg-white hover:bg-gray-100 text-gray-600 rounded-lg text-xs font-semibold border"
              >
                ปิดหน้าต่าง
              </button>
              <button 
                onClick={handleSaveNotes}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> บันทึกโน้ต
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

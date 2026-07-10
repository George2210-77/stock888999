import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, doc, getDoc, updateDoc } from 'firebase/firestore';
import { Product } from '../types';
import { compressImage } from '../utils/imageCompressor';
import QRCode from 'qrcode';
import { useShop } from '../context/ShopContext';
import {   FileText, 
  Copy, 
  RefreshCw, 
  Download, 
  Search, 
  Package, 
  ClipboardCheck, 
  CheckCircle,
  FileDown,
  Info,
  Upload,
  Trash2,
  Image as ImageIcon
} from 'lucide-react';

interface PostTemplateManagerProps {
  initialProductForCaption: Product | null;
  clearInitialProduct: () => void;
}

export default function PostTemplateManager({ initialProductForCaption, clearInitialProduct }: PostTemplateManagerProps) {
  const { getShopCollection, getShopDoc, shopId } = useShop();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  
  // Post content customizing states
  const [customHeader, setCustomHeader] = useState('✨ สินค้าพร้อมส่ง ดีไซน์พรีเมียม สวยสับไม่ซ้ำใคร ✨\nเนื้อผ้าเกรดดีที่สุด นุ่ม ใส่สบาย แมตช์ง่ายได้ทุกลุคเลยค่ะ 💖');
  const [customFooter, setCustomFooter] = useState('👉 สนใจชิ้นไหน ทักแชทส่งรูปภาพหรือแจ้งรหัสเพื่อเปิดบิลได้เลยนะคะ แม่ค้าสแตนบายตอบไวมากค่ะ! 💌');
  const [copied, setCopied] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // Load all products for the selector
  useEffect(() => {
    if (!shopId) return;

    const unsubscribe = onSnapshot(getShopCollection('products'), (snapshot) => {
      const prods: Product[] = [];
      snapshot.forEach((doc) => {
        prods.push({ id: doc.id, ...(doc.data() as any) } as Product);
      });
      setProducts(prods.sort((a, b) => b.createdAt - a.createdAt));
      setLoading(false);

      // Handle deep-link product selected from catalog

      if (initialProductForCaption) {
        const found = prods.find(p => p.id === initialProductForCaption.id);
        if (found) {
          setSelectedProduct(found);
        }
        clearInitialProduct();
      }
    });

    return unsubscribe;
  }, [initialProductForCaption]);

  // Synchronize/Refresh stock levels from database for the selected product
  const handleRefreshStock = async () => {
    if (!selectedProduct) return;
    setIsRefreshing(true);
    try {
      const docRef = getShopDoc('products', selectedProduct.id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const freshProduct = { id: docSnap.id, ...(docSnap.data() as any) } as Product;
        setSelectedProduct(freshProduct);
        
        // Also update in products list
        setProducts(prev => prev.map(p => p.id === freshProduct.id ? freshProduct : p));
        
        alert("🔄 อัพเดทสต็อกสินค้าล่าสุดเรียบร้อยแล้ว!");
      } else {
        alert("ไม่พบข้อมูลสินค้านี้ในระบบ");
      }
    } catch (err) {
      console.error("Error refreshing product:", err);
      alert("เกิดข้อผิดพลาดในการอัพเดทข้อมูลสต็อก");
    } finally {
      setIsRefreshing(false);
    }
  };

  // Helper to format THB currency
  const formatTHB = (amount: number) => {
    return new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0 }).format(amount);
  };

  // Generate the compiled post text representation
  const generateCompiledText = () => {
    if (!selectedProduct) return '';

    let text = `${customHeader}\n\n`;
    text += `🛍️ รหัสสินค้า: ${selectedProduct.code || selectedProduct.id}\n`;
    text += `🏷️ ชื่อสินค้า: ${selectedProduct.name}\n`;
    text += `💵 ราคาพิเศษ: ${formatTHB(selectedProduct.price)}\n\n`;
    text += `[ รหัสสั่งจอง สี และไซส์ทั้งหมด ]\n`;
    text += `----------------------------------\n`;

    if (selectedProduct.variants && selectedProduct.variants.length > 0) {
      selectedProduct.variants.forEach((v) => {
        text += `🎨 สี${v.color}:\n`;
        if (v.sizes && v.sizes.length > 0) {
          v.sizes.forEach((s) => {
            const dimText = s.dimension ? ` (${s.dimension})` : '';
            const sku = s.sku || `${selectedProduct.code}${v.colorCode || ''}${s.size}`;
            text += `  🔹 ไซส์ ${s.size}${dimText} ➡️ รหัสจอง: ${sku}\n`;
          });
        } else {
          text += `  (ไม่มีข้อมูลขนาดไซส์)\n`;
        }
      });
    } else {
      text += `⚠️ สินค้านี้ไม่มีตัวเลือกเพิ่มเติม\n`;
    }

    text += `----------------------------------\n\n`;
    text += `${customFooter}`;
    return text;
  };

  // Add images to the selected product (converts to base64 and updates Firestore)
  const handleAddProductImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !selectedProduct) return;

    setIsUploadingImage(true);
    try {
      const currentImages = selectedProduct.images || [];
      const newImages = [...currentImages];
      
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        // Compress image before saving to Base64
        const compressedBase64 = await compressImage(file, 800, 0.7);
        newImages.push(compressedBase64);
      }

      // Update Firestore document
      const docRef = doc(db, 'products', selectedProduct.id);
      await updateDoc(docRef, {
        images: newImages
      });

      // Update local state and list state
      const updatedProduct = {
        ...selectedProduct,
        images: newImages
      };
      setSelectedProduct(updatedProduct);
      setProducts(prev => prev.map(p => p.id === selectedProduct.id ? updatedProduct : p));

      alert("📸 อัพโหลดรูปภาพเสื้อผ้าลงเทมเพลตและอัพเดทคลังเรียบร้อย!");
    } catch (err) {
      console.error("Error uploading image:", err);
      alert("เกิดข้อผิดพลาดในการอัพโหลดรูปภาพ: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsUploadingImage(false);
    }
  };

  // Delete image from the selected product's image collection
  const handleDeleteProductImage = async (indexToDelete: number) => {
    if (!selectedProduct) return;
    if (!window.confirm("คุณต้องการลบรูปภาพนี้ออกจากคลังสินค้าใช่หรือไม่?")) return;

    try {
      const updatedImages = (selectedProduct.images || []).filter((_, idx) => idx !== indexToDelete);
      
      const docRef = doc(db, 'products', selectedProduct.id);
      await updateDoc(docRef, {
        images: updatedImages
      });

      const updatedProduct = {
        ...selectedProduct,
        images: updatedImages
      };
      setSelectedProduct(updatedProduct);
      setProducts(prev => prev.map(p => p.id === selectedProduct.id ? updatedProduct : p));

      alert("🗑️ ลบรูปภาพเรียบร้อยแล้ว");
    } catch (err) {
      console.error("Error deleting image:", err);
      alert("เกิดข้อผิดพลาดในการลบรูปภาพ");
    }
  };

  // Copy compiled post to clipboard
  const handleCopyText = () => {
    const compiled = generateCompiledText();
    if (!compiled) return;
    navigator.clipboard.writeText(compiled);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Download product image file directly to the device
  const downloadImage = async (imgUrl: string, index: number) => {
    try {
      // If selectedProduct has qrValue, overlay the QR Code!
      if (selectedProduct && selectedProduct.qrValue) {
        try {
          const img = new Image();
          img.crossOrigin = "anonymous";
          
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = (e) => reject(new Error("Failed to load image for canvas. Possible CORS issue."));
            img.src = imgUrl;
          });

          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error("Could not get 2d context");

          // Draw original image
          ctx.drawImage(img, 0, 0);

          // Generate QR code data URL
          const qrDataUrl = await QRCode.toDataURL(selectedProduct.qrValue, {
            margin: 1,
            width: 200,
            color: {
              dark: '#000000',
              light: '#ffffff'
            }
          });

          const qrImg = new Image();
          await new Promise((resolve, reject) => {
            qrImg.onload = resolve;
            qrImg.onerror = reject;
            qrImg.src = qrDataUrl;
          });

          // Compute size of QR code relative to image dimension
          const minDim = Math.min(canvas.width, canvas.height);
          let qrSize = Math.floor(minDim * 0.15); // 15% of image size
          if (qrSize < 60) qrSize = 60; // Keep a minimum size so it is readable
          if (qrSize > 250) qrSize = 250; // Keep a maximum size

          // Position at bottom-left corner
          const padding = Math.floor(minDim * 0.03) || 12;
          const x = padding;
          const y = canvas.height - qrSize - padding;

          // Draw a small white background card around QR code for absolute high-contrast scanning
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x - 4, y - 4, qrSize + 8, qrSize + 8);

          // Draw the QR Code image
          ctx.drawImage(qrImg, x, y, qrSize, qrSize);

          // Draw a clean subtle gray border around the QR card
          ctx.strokeStyle = 'rgba(0,0,0,0.1)';
          ctx.lineWidth = Math.max(1, Math.floor(minDim * 0.002));
          ctx.strokeRect(x - 4, y - 4, qrSize + 8, qrSize + 8);

          // Trigger download
          const canvasDataUrl = canvas.toDataURL('image/png');
          const link = document.createElement('a');
          link.href = canvasDataUrl;
          link.download = `product-${selectedProduct.code || 'img'}-${index + 1}-qr.png`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          return;
        } catch (canvasErr) {
          console.warn("Canvas overlay failed (CORS or other), falling back to original download:", canvasErr);
        }
      }

      // Fallback or original behavior when no QR is needed/possible
      if (imgUrl.startsWith('data:')) {
        const link = document.createElement('a');
        link.href = imgUrl;
        link.download = `product-${selectedProduct?.code || 'img'}-${index + 1}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
      }

      const response = await fetch(imgUrl);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `product-${selectedProduct?.code || 'img'}-${index + 1}.png`;
      document.body.appendChild(link);
      link.click();
      
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      console.error("Failed to download image:", err);
      // Fallback: open in new tab
      window.open(imgUrl, '_blank');
    }
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    (p.code && p.code.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Upper Descriptive Card */}
      <div className="bg-slate-900 rounded-3xl p-6 lg:p-8 text-white relative overflow-hidden shadow-xl shadow-slate-100">
        <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl -mr-16 -mt-16"></div>
        <div className="relative z-10 max-w-2xl space-y-3">
          <span className="text-[10px] uppercase font-bold tracking-widest bg-indigo-500/30 px-3 py-1 rounded-full text-indigo-200">
            Post Template Manager
          </span>
          <h2 className="text-xl lg:text-2xl font-black tracking-tight">
            ระบบสร้างเทมเพลตโพสต์เขียนขายเสื้อผ้า
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed font-medium">
            ดึงสต็อกเสื้อผ้าแต่ละสีและไซส์ล่าสุดจากฐานข้อมูลโดยตรง นำมารวมกับคำโปรยขายแสนสวย 
            คัดลอกข้อความไปวางโพสบนหน้าแฟนเพจหรือไลฟ์สดได้ทันที ปราศจากความผิดพลาดเรื่องสต็อก!
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Hand: Product Catalog selection rail */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
              <Package className="w-4 h-4 text-indigo-600" /> เลือกสินค้าที่ต้องการโพสต์
            </h3>
            
            {/* Search inputs */}
            <div className="relative">
              <input 
                type="text" 
                placeholder="ค้นชื่อสินค้า หรือ รหัสสินค้า..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-xs px-3.5 py-2.5 pl-9 rounded-xl focus:outline-hidden font-medium text-gray-900 placeholder:text-gray-400"
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            </div>

            {/* List */}
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {loading ? (
                <div className="text-center py-8 text-xs text-gray-400">กำลังโหลดรายการสินค้า...</div>
              ) : filteredProducts.length === 0 ? (
                <div className="text-center py-8 text-xs text-gray-400">ไม่พบเสื้อผ้าที่ค้นหา</div>
              ) : (
                filteredProducts.map((p) => {
                  const isSelected = selectedProduct?.id === p.id;
                  const totalStock = (p.variants || []).reduce((acc, curr) => 
                    acc + (curr.sizes || []).reduce((sAcc, s) => sAcc + s.stock, 0), 0
                  );
                  return (
                    <button
                      key={p.id}
                      onClick={() => {
                        setSelectedProduct(p);
                        setCopied(false);
                      }}
                      className={`w-full p-3 rounded-xl text-left transition-all border cursor-pointer flex gap-3 ${
                        isSelected 
                          ? 'bg-indigo-50/70 border-indigo-200 shadow-xs shadow-indigo-100' 
                          : 'bg-white border-gray-100 hover:border-gray-200 hover:bg-slate-50/40'
                      }`}
                    >
                      {/* Image Thumbnail */}
                      <div className="w-12 h-12 rounded-lg bg-slate-100 shrink-0 overflow-hidden border">
                        {p.images && p.images.length > 0 ? (
                          <img src={p.images[0]} alt={p.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-300 font-bold text-[10px]">NO PIC</div>
                        )}
                      </div>
                      
                      {/* Info details */}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold text-indigo-600 uppercase font-mono truncate">{p.code || 'NO-CODE'}</span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${totalStock > 10 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                            คลัง: {totalStock}
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-gray-800 truncate">{p.name}</h4>
                        <p className="text-[10px] text-gray-500 font-bold">{formatTHB(p.price)}</p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Hand: Post drafting, synchronizing, image downloads & preview */}
        <div className="lg:col-span-8 space-y-6">
          {selectedProduct ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              
              {/* Drafting Area */}
              <div className="md:col-span-6 space-y-4">
                <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-indigo-600" /> คำโปรยหัวและท้ายโพส
                    </h3>
                    <button
                      onClick={handleRefreshStock}
                      disabled={isRefreshing}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-bold inline-flex items-center gap-1.5 bg-indigo-50 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                      อัพเดทสต็อกล่าสุด
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">1. คำเกริ่นหัวโพส (Intro Text)</label>
                      <textarea
                        rows={4}
                        value={customHeader}
                        onChange={(e) => setCustomHeader(e.target.value)}
                        placeholder="คำต้อนรับ ยินดีต้อนรับ หรือเกริ่นนำสินค้า..."
                        className="w-full bg-slate-50 border border-slate-200 text-xs p-3 rounded-xl focus:outline-hidden font-medium text-gray-800"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">2. ท้ายโพส (Call to Action)</label>
                      <textarea
                        rows={3}
                        value={customFooter}
                        onChange={(e) => setCustomFooter(e.target.value)}
                        placeholder="ช่องทางการสั่งซื้อ รายละเอียดโอนเงิน หรือปิดท้าย..."
                        className="w-full bg-slate-50 border border-slate-200 text-xs p-3 rounded-xl focus:outline-hidden font-medium text-gray-800"
                      />
                    </div>
                  </div>

                  {/* Informational tip */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <p className="text-[10px] text-gray-500 leading-relaxed">
                      ตารางสรุปไซส์และจำนวนคงเหลือจะจัดกลุ่มแยกตามเฉดสีโดยอัตโนมัติ เพื่อให้ผู้สั่งจองเห็นขนาดและสต็อกคงเหลือก่อนสั่งซื้อ
                    </p>
                  </div>
                </div>

                {/* Product Media assets download box */}
                <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
                      <Download className="w-4 h-4 text-emerald-600" /> คลังรูปภาพสินค้า ({selectedProduct.images?.length || 0})
                    </h3>
                    
                    {/* Inline file input trigger */}
                    <label className="text-xs text-indigo-600 hover:text-indigo-800 font-bold inline-flex items-center gap-1 cursor-pointer bg-indigo-50 px-2.5 py-1.5 rounded-lg transition-all">
                      <Upload className="w-3.5 h-3.5" />
                      <span>อัพโหลดรูปเพิ่ม</span>
                      <input 
                        type="file" 
                        multiple 
                        accept="image/*" 
                        onChange={handleAddProductImage} 
                        className="hidden" 
                        disabled={isUploadingImage}
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-gray-400">อัพโหลดรูปภาพของเสื้อผ้าแบบนี้เข้าเทมเพลต และดาวน์โหลดรูปเก็บไว้ในเครื่องเพื่อนำไปโพสต์ได้รวดเร็ว</p>

                  {isUploadingImage && (
                    <div className="text-center py-2 text-xs text-indigo-600 font-semibold animate-pulse">
                      กำลังอัพโหลดรูปภาพ...
                    </div>
                  )}

                  {selectedProduct.images && selectedProduct.images.length > 0 ? (
                    <div className="grid grid-cols-3 gap-2.5">
                      {selectedProduct.images.map((imgUrl, index) => (
                        <div key={index} className="group relative aspect-square rounded-lg overflow-hidden border bg-slate-50">
                          <img src={imgUrl} alt="Thumbnail" className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-all flex flex-col items-center justify-center text-white text-[10px] font-bold gap-2">
                            <button
                              type="button"
                              onClick={() => downloadImage(imgUrl, index)}
                              className="bg-emerald-600/90 hover:bg-emerald-600 text-white px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer w-24 justify-center"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              ดาวน์โหลด
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProductImage(index)}
                              className="bg-rose-600/95 hover:bg-rose-600 text-white px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer w-24 justify-center"
                              title="ลบรูปภาพนี้ออกจากสินค้า"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              ลบรูปภาพ
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-6 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                      <p className="text-xs text-gray-400">ยังไม่ได้อัพโหลดรูปภาพสำหรับเสื้อผ้านี้</p>
                      <label className="text-xs text-indigo-600 hover:underline font-bold mt-2 inline-block cursor-pointer">
                        คลิกที่นี่เพื่ออัพโหลดรูปแรก
                        <input 
                          type="file" 
                          multiple 
                          accept="image/*" 
                          onChange={handleAddProductImage} 
                          className="hidden" 
                          disabled={isUploadingImage}
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {/* Preview and Copy Output Container */}
              <div className="md:col-span-6 space-y-4">
                <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/60 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
                      <ClipboardCheck className="w-4 h-4 text-indigo-600" /> พรีวิวข้อความโพสขายจริง
                    </h3>
                    <button
                      onClick={handleCopyText}
                      className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm transition-all cursor-pointer ${
                        copied 
                          ? 'bg-emerald-600 text-white' 
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                    >
                      {copied ? (
                        <>
                          <CheckCircle className="w-3.5 h-3.5" /> คัดลอกแล้ว!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> คัดลอกข้อความทั้งหมด
                        </>
                      )}
                    </button>
                  </div>

                  {/* Visual rendered paper sheet */}
                  <div className="bg-white rounded-xl border border-slate-200 p-4 font-sans text-xs text-slate-800 leading-relaxed whitespace-pre-wrap select-all font-medium min-h-96 shadow-inner max-h-[500px] overflow-y-auto">
                    {generateCompiledText()}
                  </div>
                </div>
              </div>

            </div>
          ) : (
            <div className="bg-white rounded-2xl p-12 text-center border border-gray-100 flex flex-col items-center justify-center text-gray-400">
              <FileText className="w-16 h-16 text-gray-200 mb-3" />
              <p className="text-sm font-bold text-gray-600">ยังไม่ได้เลือกแบบสินค้า</p>
              <p className="text-xs text-gray-400 mt-1">กรุณากดเลือกสินค้าจากรายการทางด้านซ้ายเพื่อแต่งโพสต์และคัดลอกสต็อก</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

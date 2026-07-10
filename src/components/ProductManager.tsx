import React, { useState, useEffect, useMemo } from 'react';
import jsQR from 'jsqr';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  setDoc,
  doc, 
  updateDoc, 
  deleteDoc,
  getDoc
} from 'firebase/firestore';
import { db } from '../firebase';
import { Product, ColorVariant, SizeDetail } from '../types';
import { useShop } from '../context/ShopContext';
import { compressImage } from '../utils/imageCompressor';
import {   Plus, 
  Search, 
  Edit2, 
  Trash2, 
  Package, 
  ChevronDown, 
  ChevronUp, 
  X, 
  Check, 
  DollarSign, 
  Image,
  QrCode, 
  Sliders,
  Filter,
  Sparkles,
  LayoutGrid,
  List,
  Upload,
  Download,
  FileSpreadsheet,
  Database
} from 'lucide-react';

interface ProductManagerProps {
  onSelectProductForCaption?: (product: Product) => void;
  setActiveTab?: (tab: string) => void;
}

const DEFAULT_CATEGORIES = ["เสื้อยืด", "เดรส", "กางเกง", "เสื้อคลุม", "กระโปรง", "อื่นๆ"];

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

export default function ProductManager({ onSelectProductForCaption, setActiveTab }: ProductManagerProps) {
  const { getShopCollection, getShopDoc, shopId } = useShop();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Advanced filters state
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [stockStatus, setStockStatus] = useState<string>('all'); // 'all' | 'inStock' | 'lowStock' | 'outOfStock'
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [minDimension, setMinDimension] = useState<string>('');
  const [maxDimension, setMaxDimension] = useState<string>('');
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  
  // Modal controllers
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);

  // Import/Export Stock state
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [importPreviewList, setImportPreviewList] = useState<Array<{
    productId: string;
    productName: string;
    color: string;
    size: string;
    oldStock: number;
    newStock: number;
    oldCost?: number;
    newCost?: number;
    oldPrice?: number;
    newPrice?: number;
    dimension?: string;
  }>>([]);
  const [isImportingLoading, setIsImportingLoading] = useState(false);

  // New/Edit product form states
  const [code, setCode] = useState(''); // Brand code, e.g., 'R'
  const [name, setName] = useState('');
  const [qrValue, setQrValue] = useState(''); // New custom QR value
  const [price, setPrice] = useState<number>(0);
  const [cost, setCost] = useState<number>(0);
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [variants, setVariants] = useState<ColorVariant[]>([
    { 
      color: 'สีขาว', 
      colorCode: 'WH1', 
      sizes: [
        { size: 'S', dimension: '23.5*30', stock: 10, sku: 'RWH1S' },
        { size: 'M', dimension: '24*30.5', stock: 10, sku: 'RWH1M' },
        { size: 'L', dimension: '24.5*31', stock: 10, sku: 'RWH1L' },
        { size: 'XL', dimension: '25*31.5', stock: 5, sku: 'RWH1XL' }
      ] 
    }
  ]);

  // Collapsed states for product stock breakdown row
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  // Variant editor helpers
  const [newColorName, setNewColorName] = useState('');
  const [newColorCode, setNewColorCode] = useState('');

  const generateRandomQRValue = () => {
    const prefix = "CHIC";
    const randNum = Math.floor(100000 + Math.random() * 900000);
    setQrValue(`${prefix}-${randNum}`);
  };

  const [qrScanStatus, setQrScanStatus] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle');
  const [qrScanMessage, setQrScanMessage] = useState('');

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
              setSearch(scannedValue);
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

  useEffect(() => {
    if (!shopId) return;

    const unsubscribe = onSnapshot(getShopCollection('products'), (snapshot) => {
      const productsData: Product[] = [];
      snapshot.forEach((doc) => {
        productsData.push({ id: doc.id, ...doc.data() } as Product);
      });
      setProducts(productsData);
      setLoading(false);
    });

    return unsubscribe;
  }, [shopId]);

  const handleOpenAddModal = () => {
    setIsEditing(false);
    setEditingProductId(null);
    setCode('R');
    setName('');
    setQrValue('');
    setPrice(290);
    setCost(120);
    setCategory('เสื้อยืด');
    setDescription('');
    setImageUrl('https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=500&auto=format&fit=crop&q=60');
    setVariants([
      { 
        color: 'สีขาว', 
        colorCode: 'WH1', 
        sizes: [
          { size: 'S', dimension: '23.5*30', stock: 10, sku: 'RWH1S' },
          { size: 'M', dimension: '24*30.5', stock: 10, sku: 'RWH1M' },
          { size: 'L', dimension: '24.5*31', stock: 10, sku: 'RWH1L' },
          { size: 'XL', dimension: '25*31.5', stock: 5, sku: 'RWH1XL' }
        ] 
      },
      { 
        color: 'สีดำ', 
        colorCode: 'BK1', 
        sizes: [
          { size: 'S', dimension: '23.5*30', stock: 10, sku: 'RBK1S' },
          { size: 'M', dimension: '24*30.5', stock: 10, sku: 'RBK1M' },
          { size: 'L', dimension: '24.5*31', stock: 10, sku: 'RBK1L' },
          { size: 'XL', dimension: '25*31.5', stock: 5, sku: 'RBK1XL' }
        ] 
      }
    ]);
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (p: Product) => {
    setIsEditing(true);
    setEditingProductId(p.id);
    setCode(p.code);
    setName(p.name);
    setQrValue(p.qrValue || '');
    setPrice(p.price);
    setCost(p.cost);
    setCategory(p.category);
    setDescription(p.description);
    setImageUrl(p.imageUrl);
    setVariants(JSON.parse(JSON.stringify(p.variants))); // Deep copy
    setIsAddModalOpen(true);
  };

  const handleAddColorVariant = () => {
    if (!newColorName.trim()) return;
    const colorName = newColorName.trim();
    const colorCode = newColorCode.trim().toUpperCase() || 'VAR';
    setVariants([
      ...variants,
      { 
        color: colorName, 
        colorCode: colorCode,
        sizes: [
          { size: 'S', dimension: '23.5*30', stock: 10, sku: `${code}${colorCode}S` },
          { size: 'M', dimension: '24*30.5', stock: 10, sku: `${code}${colorCode}M` },
          { size: 'L', dimension: '24.5*31', stock: 10, sku: `${code}${colorCode}L` },
          { size: 'XL', dimension: '25*31.5', stock: 5, sku: `${code}${colorCode}XL` }
        ]
      }
    ]);
    setNewColorName('');
    setNewColorCode('');
  };

  const handleRemoveColorVariant = (index: number) => {
    if (variants.length <= 1) return;
    setVariants(variants.filter((_, i) => i !== index));
  };

  const handleAddSizeRow = (variantIndex: number) => {
    const updated = [...variants];
    const newSizeName = 'M';
    const colorCode = updated[variantIndex].colorCode || 'VAR';
    updated[variantIndex].sizes = [
      ...(updated[variantIndex].sizes || []),
      { size: newSizeName, dimension: '', stock: 0, sku: `${code}${colorCode}${newSizeName}` }
    ];
    setVariants(updated);
  };

  const handleRemoveSizeRow = (variantIndex: number, sizeIndex: number) => {
    const updated = [...variants];
    updated[variantIndex].sizes = updated[variantIndex].sizes.filter((_, i) => i !== sizeIndex);
    setVariants(updated);
  };

  const handleSizeRowChange = (variantIndex: number, sizeIndex: number, field: 'size' | 'dimension' | 'stock' | 'sku', value: any) => {
    const updated = [...variants];
    const target = updated[variantIndex].sizes[sizeIndex];
    if (!target) return;
    if (field === 'size') {
      target.size = value;
      // Auto-update SKU as brandCode + colorCode + sizeName
      const colorCode = updated[variantIndex].colorCode || 'VAR';
      target.sku = `${code}${colorCode}${value.toUpperCase()}`;
    } else if (field === 'dimension') {
      target.dimension = value;
    } else if (field === 'stock') {
      target.stock = Math.max(0, Number(value));
    } else if (field === 'sku') {
      target.sku = value.toUpperCase();
    }
    setVariants(updated);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || !name) return;

    const productData = {
      code,
      name,
      price: Number(price),
      cost: Number(cost),
      category,
      description,
      imageUrl: imageUrl || "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=500",
      variants,
      totalSold: isEditing ? (products.find(p => p.id === editingProductId)?.totalSold || 0) : 0,
      createdAt: isEditing ? (products.find(p => p.id === editingProductId)?.createdAt || Date.now()) : Date.now(),
      qrValue: qrValue || ''
    };

    try {
      if (isEditing && editingProductId) {
        await setDoc(getShopDoc('products', editingProductId), productData, { merge: true });
      } else {
        const id = `prod-${Date.now()}`;
        await setDoc(getShopDoc('products', id), { id, ...productData });
      }
      setIsAddModalOpen(false);
    } catch (err) {
      console.error("Error saving product:", err);
    }
  };

  const handleDeleteProduct = (product: Product) => {
    setProductToDelete(product);
  };

  const confirmDeleteProduct = async () => {
    if (!productToDelete) return;
    try {
      await deleteDoc(getShopDoc('products', productToDelete.id));
      setProductToDelete(null);
    } catch (err) {
      console.error("Error deleting product:", err);
    }
  };

  // Export stock to CSV
  const handleExportStock = () => {
    // CSV Header with Thai instructions
    const headers = [
      'Product ID',
      'Product Code (รหัสสินค้า)',
      'Product Name (ชื่อสินค้า)',
      'Category (หมวดหมู่)',
      'Cost (ต้นทุน)',
      'Price (ราคาขาย)',
      'Color (สี)',
      'Color Code (รหัสสี)',
      'Size (ไซส์)',
      'Dimension (สัดส่วน)',
      'SKU',
      'Stock (จำนวนสต็อก)',
    ];

    const rows: string[][] = [];

    products.forEach((p) => {
      p.variants.forEach((v) => {
        const sizes = v.sizes || [];
        sizes.forEach((sz) => {
          rows.push([
            p.id,
            p.code || '',
            p.name.replace(/,/g, ' ').replace(/"/g, '""'), // escape comma and quote
            p.category || '',
            String(p.cost || 0),
            String(p.price || 0),
            v.color.replace(/,/g, ' ').replace(/"/g, '""'),
            v.colorCode || '',
            sz.size,
            (sz.dimension || '').replace(/,/g, ' ').replace(/"/g, '""'),
            sz.sku || '',
            String(sz.stock || 0)
          ]);
        });
      });
    });

    // Convert to CSV String (using BOM for Thai encoding support in Excel)
    const csvContent = "\uFEFF" + [
      headers.join(','),
      ...rows.map(row => row.map(val => {
        // Wrap with quotes
        const safeVal = val.replace(/"/g, '""');
        return `"${safeVal}"`;
      }).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `รายงานสต็อกสินค้า_${new Date().toLocaleDateString('th-TH').replace(/\//g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Parse imported CSV file
  const handleImportCSV = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const text = e.target?.result as string;
        if (!text) return;

        // Split by lines
        const lines = text.split(/\r?\n/);
        if (lines.length < 2) {
          alert('ไฟล์ไม่มีข้อมูลหรือรูปแบบไม่ถูกต้อง');
          return;
        }

        // CSV parsing function that respects quotes and commas correctly
        const parseCSVLine = (line: string) => {
          const result = [];
          let current = '';
          let inQuotes = false;
          for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"') {
              inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
              result.push(current.trim());
              current = '';
            } else {
              current += char;
            }
          }
          result.push(current.trim());
          return result;
        };

        const headers = parseCSVLine(lines[0]);
        const productIdIdx = headers.indexOf('Product ID');
        const colorIdx = headers.indexOf('Color (สี)');
        const sizeIdx = headers.indexOf('Size (ไซส์)');
        const stockIdx = headers.indexOf('Stock (จำนวนสต็อก)');
        const costIdx = headers.indexOf('Cost (ต้นทุน)');
        const priceIdx = headers.indexOf('Price (ราคาขาย)');
        const dimIdx = headers.indexOf('Dimension (สัดส่วน)');

        if (productIdIdx === -1 || colorIdx === -1 || sizeIdx === -1 || stockIdx === -1) {
          alert('❌ ไฟล์ไม่ถูกต้อง! กรุณาใช้ไฟล์ CSV ที่ส่งออกจากระบบเท่านั้น เพื่อความปลอดภัยของรหัสสินค้า');
          return;
        }

        const updatesList: Array<{
          productId: string;
          productName: string;
          color: string;
          size: string;
          oldStock: number;
          newStock: number;
          oldCost?: number;
          newCost?: number;
          oldPrice?: number;
          newPrice?: number;
          dimension?: string;
        }> = [];

        for (let i = 1; i < lines.length; i++) {
          const line = lines[i];
          if (!line.trim()) continue;

          const cols = parseCSVLine(line);
          const productId = cols[productIdIdx];
          const colorName = cols[colorIdx];
          const sizeName = cols[sizeIdx];
          const rawStock = cols[stockIdx];

          if (!productId || !colorName || !sizeName) continue;

          // Remove potential wrapping quotes
          const cleanProductId = productId.replace(/^"|"$/g, '');
          const cleanColorName = colorName.replace(/^"|"$/g, '');
          const cleanSizeName = sizeName.replace(/^"|"$/g, '');

          const targetProduct = products.find(p => p.id === cleanProductId);
          if (!targetProduct) continue;

          const targetVariant = targetProduct.variants.find(v => v.color === cleanColorName);
          if (!targetVariant) continue;

          const targetSize = (targetVariant.sizes || []).find(s => s.size === cleanSizeName);
          if (!targetSize) continue;

          const newStockVal = parseInt(rawStock.replace(/^"|"$/g, ''), 10);
          if (isNaN(newStockVal)) continue;

          const newCostVal = costIdx !== -1 && cols[costIdx] ? parseFloat(cols[costIdx].replace(/^"|"$/g, '')) : undefined;
          const newPriceVal = priceIdx !== -1 && cols[priceIdx] ? parseFloat(cols[priceIdx].replace(/^"|"$/g, '')) : undefined;
          const newDimVal = dimIdx !== -1 ? cols[dimIdx].replace(/^"|"$/g, '') : undefined;

          if (targetSize.stock !== newStockVal || 
              (newCostVal !== undefined && targetProduct.cost !== newCostVal) || 
              (newPriceVal !== undefined && targetProduct.price !== newPriceVal) ||
              (newDimVal !== undefined && targetSize.dimension !== newDimVal)) {
            
            updatesList.push({
              productId: cleanProductId,
              productName: targetProduct.name,
              color: cleanColorName,
              size: cleanSizeName,
              oldStock: targetSize.stock,
              newStock: newStockVal,
              oldCost: targetProduct.cost,
              newCost: newCostVal,
              oldPrice: targetProduct.price,
              newPrice: newPriceVal,
              dimension: newDimVal
            });
          }
        }

        if (updatesList.length === 0) {
          alert('💡 ข้อมูลตรงกันอยู่แล้ว ไม่พบความเปลี่ยนแปลงของสต็อกเสื้อผ้าในไฟล์นี้');
          return;
        }

        setImportPreviewList(updatesList);
      } catch (err) {
        console.error(err);
        alert('เกิดข้อผิดพลาดในการอ่านไฟล์ CSV กรุณาตรวจสอบรูปแบบไฟล์');
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  // Apply CSV imports back to Firebase
  const handleApplyImportUpdates = async () => {
    setIsImportingLoading(true);
    try {
      // Import the Firebase writeBatch
      const { writeBatch } = await import('firebase/firestore');
      const batch = writeBatch(db);
      
      const updatesByProduct: { [productId: string]: typeof importPreviewList } = {};
      importPreviewList.forEach(item => {
        if (!updatesByProduct[item.productId]) {
          updatesByProduct[item.productId] = [];
        }
        updatesByProduct[item.productId].push(item);
      });

      for (const [productId, items] of Object.entries(updatesByProduct)) {
        const prodRef = getShopDoc('products', productId);
        const prodSnap = await getDoc(prodRef);
        if (prodSnap.exists()) {
          const prodData = prodSnap.data() as Product;
          
          let updatedCost = prodData.cost;
          let updatedPrice = prodData.price;

          const updatedVariants = prodData.variants.map(v => {
            const colorUpdates = items.filter(x => x.color === v.color);
            if (colorUpdates.length > 0) {
              const updatedSizes = (v.sizes || []).map(s => {
                const sizeUpdate = colorUpdates.find(x => x.size === s.size);
                if (sizeUpdate) {
                  return { 
                    ...s, 
                    stock: sizeUpdate.newStock,
                    dimension: sizeUpdate.dimension !== undefined ? sizeUpdate.dimension : s.dimension
                  };
                }
                return s;
              });
              return { ...v, sizes: updatedSizes };
            }
            return v;
          });

          // Check if cost/price was updated
          items.forEach(x => {
            if (x.newCost !== undefined && !isNaN(x.newCost)) updatedCost = x.newCost;
            if (x.newPrice !== undefined && !isNaN(x.newPrice)) updatedPrice = x.newPrice;
          });

          batch.update(prodRef, {
            variants: updatedVariants,
            cost: updatedCost,
            price: updatedPrice
          });
        }
      }

      await batch.commit();
      alert(`🎉 นำเข้าและอัพเดทข้อมูลคลังสินค้าสำเร็จทั้งหมด ${importPreviewList.length} รายการ!`);
      setImportPreviewList([]);
      setIsImportExportOpen(false);
    } catch (err) {
      console.error(err);
      alert('เกิดข้อผิดพลาดในการเซฟข้อมูลสต็อกที่นำเข้า');
    } finally {
      setIsImportingLoading(false);
    }
  };

  // Quick Stock update helper
  const handleQuickStockSave = async (product: Product, variantIndex: number, sizeIndex: number, change: number) => {
    const updatedVariants = JSON.parse(JSON.stringify(product.variants));
    const targetSize = updatedVariants[variantIndex].sizes[sizeIndex];
    if (targetSize) {
      targetSize.stock = Math.max(0, targetSize.stock + change);
    }
    try {
      await updateDoc(getShopDoc('products', product.id), {
        variants: updatedVariants
      });
    } catch (err) {
      console.error("Error updating stock:", err);
    }
  };

  // Helper for stock total
  const getProductTotalStock = (p: Product) => {
    return p.variants.reduce((sum, variant) => {
      return sum + (variant.sizes || []).reduce((sSum, sizeObj) => sSum + sizeObj.stock, 0);
    }, 0);
  };

  // Extract all available colors from actual products in the system
  const allAvailableColors = useMemo(() => {
    const colorsSet = new Set<string>();
    products.forEach(p => {
      p.variants.forEach(v => {
        if (v.color) colorsSet.add(v.color.trim());
      });
    });
    return Array.from(colorsSet).sort();
  }, [products]);

  // Dynamic categories list from existing products + defaults
  const dynamicCategories = useMemo(() => {
    return Array.from(new Set([
      ...products.map(p => p.category).filter(Boolean),
      ...DEFAULT_CATEGORIES
    ]));
  }, [products]);

  // Extract all available sizes from actual products in the system, fallback to standard sizes
  const allAvailableSizes = useMemo(() => {
    const sizesSet = new Set<string>();
    products.forEach(p => {
      p.variants.forEach(v => {
        (v.sizes || []).forEach(sz => {
          if (sz.size) sizesSet.add(sz.size.trim().toUpperCase());
        });
      });
    });
    const combined = Array.from(sizesSet);
    const defaults = ['S', 'M', 'L', 'XL', '2XL', 'Free'];
    if (combined.length === 0) return defaults;
    
    // Sort standard clothing sizes first, then alphabetically
    const order = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', 'FREE'];
    return combined.sort((a, b) => {
      const idxA = order.indexOf(a);
      const idxB = order.indexOf(b);
      if (idxA > -1 && idxB > -1) return idxA - idxB;
      if (idxA > -1) return -1;
      if (idxB > -1) return 1;
      return a.localeCompare(b);
    });
  }, [products]);

  // Filter products
  const filteredProducts = products.filter(p => {
    // 1. Text Search (Name, Code, Category, Variant color/code, SKU)
    const q = search.trim().toLowerCase();
    let matchesSearch = true;
    if (q) {
      const matchesBasic = p.name.toLowerCase().includes(q) || 
                           p.category.toLowerCase().includes(q) || 
                           p.code.toLowerCase().includes(q) ||
                           (p.qrValue && p.qrValue.toLowerCase().includes(q));
      
      const matchesVariant = p.variants.some(v => {
        const colorCode = (v.colorCode || '').toLowerCase();
        const combined = (p.code + colorCode).toLowerCase();
        if (combined.includes(q) || q.includes(combined)) return true;
        if (v.color.toLowerCase().includes(q)) return true;
        return (v.sizes || []).some(sz => {
          const sku = (sz.sku || '').toLowerCase();
          return sku.includes(q) || q.includes(sku);
        });
      });
      
      matchesSearch = matchesBasic || matchesVariant;
    }

    // 2. Categories Filter (Selected checkboxes)
    let matchesCategory = true;
    if (selectedCategories.length > 0) {
      matchesCategory = selectedCategories.includes(p.category);
    }

    // 3. Colors Filter (Selected checkboxes)
    let matchesColor = true;
    if (selectedColors.length > 0) {
      matchesColor = p.variants.some(v => selectedColors.includes(v.color.trim()));
    }

    // 4. Stock Status Filter
    let matchesStock = true;
    const totalStock = getProductTotalStock(p);
    if (stockStatus === 'inStock') {
      matchesStock = totalStock > 0;
    } else if (stockStatus === 'lowStock') {
      matchesStock = totalStock > 0 && totalStock < 10;
    } else if (stockStatus === 'outOfStock') {
      matchesStock = totalStock === 0;
    }

    // 5. Price Filter
    let matchesPrice = true;
    const minP = minPrice ? Number(minPrice) : null;
    const maxP = maxPrice ? Number(maxPrice) : null;
    if (minP !== null && p.price < minP) matchesPrice = false;
    if (maxP !== null && p.price > maxP) matchesPrice = false;

    // 6. Sizes Filter (S, M, L, XL, etc.)
    let matchesSizes = true;
    if (selectedSizes.length > 0) {
      matchesSizes = p.variants.some(v => 
        (v.sizes || []).some(sz => selectedSizes.includes(sz.size.trim().toUpperCase()))
      );
    }

    // 7. Dimension/Proportion Range Filter (e.g. 23.5 to 25.5)
    let matchesDimension = true;
    const minD = minDimension ? Number(minDimension) : null;
    const maxD = maxDimension ? Number(maxDimension) : null;
    if (minD !== null || maxD !== null) {
      matchesDimension = p.variants.some(v => 
        (v.sizes || []).some(sz => {
          if (!sz.dimension) return false;
          // Extract floating or integer numbers from dimension string (e.g. "23.5*30" -> [23.5, 30])
          const numbers = (sz.dimension.match(/\d+(\.\d+)?/g) || []).map(Number);
          if (numbers.length === 0) return false;
          
          return numbers.some(n => {
            const afterMin = minD === null || n >= minD;
            const beforeMax = maxD === null || n <= maxD;
            return afterMin && beforeMax;
          });
        })
      );
    }

    return matchesSearch && matchesCategory && matchesColor && matchesStock && matchesPrice && matchesSizes && matchesDimension;
  });

  const hasActiveFilters = 
    selectedCategories.length > 0 || 
    selectedColors.length > 0 || 
    stockStatus !== 'all' || 
    minPrice !== '' || 
    maxPrice !== '' ||
    minDimension !== '' ||
    maxDimension !== '' ||
    selectedSizes.length > 0;

  const handleResetFilters = () => {
    setSelectedCategories([]);
    setSelectedColors([]);
    setStockStatus('all');
    setMinPrice('');
    setMaxPrice('');
    setMinDimension('');
    setMaxDimension('');
    setSelectedSizes([]);
    setSearch('');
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
    <div className="space-y-6" id="product-manager-view">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">คลังสินค้าและสต็อก (Products & Stock)</h2>
          <p className="text-sm text-gray-500">จัดการเสื้อผ้าแฟชั่น ราคา ทุน และอัพเดทจำนวนสต็อกแยกตามสี ไซส์ และขนาดพิเศษ</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button 
            onClick={() => setIsImportExportOpen(true)}
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-4 py-2.5 rounded-xl font-bold flex items-center gap-1.5 shadow-3xs transition-all text-sm cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> นำเข้า/ส่งออกสต็อก
          </button>
          <button 
            onClick={handleOpenAddModal}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl font-semibold flex items-center gap-1.5 shadow-sm transition-all text-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> เพิ่มแบบเสื้อผ้าใหม่
          </button>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="space-y-3">
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input 
                type="text" 
                placeholder="ค้นหาด้วย ชื่อสินค้า, รหัสสินค้า, หรือสติ๊กเกอร์..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-gray-50 text-gray-900 placeholder-gray-400 pl-10 pr-10 py-2 rounded-xl text-sm border border-gray-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-medium"
              />
              {search && (
                <button 
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            
            {/* Intelligent QR Scanner Upload Button */}
            <label className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-3xs transition-all text-xs cursor-pointer shrink-0" title="อัพโหลดรูปภาพสินค้าที่มี QR Code เพื่อสแกนค้นหาด่วน">
              <QrCode className="w-4 h-4 text-indigo-600" />
              <span className="hidden sm:inline text-indigo-700">สแกนค้นหาด้วยรูป</span>
              <input 
                type="file" 
                accept="image/*" 
                onChange={handleQRScanUpload} 
                className="hidden" 
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="px-3.5 py-2 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> ล้างตัวกรอง
              </button>
            )}

            {/* View Mode Switcher */}
            <div className="flex items-center bg-gray-50 p-1 rounded-xl border border-gray-100 mr-1 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('card')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${viewMode === 'card' ? 'bg-white text-indigo-600 shadow-xs' : 'text-gray-500 hover:text-gray-800'}`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>การ์ดสินค้า</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${viewMode === 'table' ? 'bg-white text-indigo-600 shadow-xs' : 'text-gray-500 hover:text-gray-800'}`}
              >
                <List className="w-3.5 h-3.5" />
                <span>ตาราง</span>
              </button>
            </div>

            <button 
              onClick={() => setShowFilterPanel(!showFilterPanel)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${showFilterPanel ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm' : 'bg-gray-50 border-gray-100 text-gray-700 hover:bg-gray-100'}`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>ตัวกรองสินค้า</span>
              {hasActiveFilters && (
                <span className="bg-rose-500 text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full font-bold ml-1">
                  {[
                    selectedCategories.length > 0 ? 1 : 0,
                    selectedColors.length > 0 ? 1 : 0,
                    stockStatus !== 'all' ? 1 : 0,
                    minPrice || maxPrice ? 1 : 0,
                    minDimension || maxDimension ? 1 : 0,
                    selectedSizes.length > 0 ? 1 : 0
                  ].reduce((a, b) => a + b, 0)}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* QR Scanning Status Notification Banner */}
        {qrScanStatus !== 'idle' && (
          <div className={`p-4 rounded-xl text-xs font-bold flex items-center gap-3 transition-all ${
            qrScanStatus === 'scanning' ? 'bg-indigo-50 text-indigo-800 border border-indigo-100 shadow-3xs' :
            qrScanStatus === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-100 shadow-3xs animate-bounce' :
            'bg-rose-50 text-rose-800 border border-rose-100 shadow-3xs'
          }`}>
            <span className="relative flex h-2 w-2 shrink-0">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${qrScanStatus === 'scanning' ? 'bg-indigo-400' : qrScanStatus === 'success' ? 'bg-emerald-400' : 'bg-rose-400'}`}></span>
              <span className={`relative inline-flex rounded-full h-2 w-2 ${qrScanStatus === 'scanning' ? 'bg-indigo-500' : qrScanStatus === 'success' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
            </span>
            <p className="flex-1 font-semibold">{qrScanMessage}</p>
            {qrScanStatus !== 'scanning' && (
              <button 
                onClick={() => { setQrScanStatus('idle'); setQrScanMessage(''); }} 
                className="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-black/5 transition-all cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Collapsible Advanced Filters Panel */}
        {showFilterPanel && (
          <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 space-y-4 animate-fadeIn">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-5">
              {/* Category */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">หมวดหมู่สินค้า</h4>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {dynamicCategories.map(cat => {
                    const isChecked = selectedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          if (isChecked) {
                            setSelectedCategories(selectedCategories.filter(c => c !== cat));
                          } else {
                            setSelectedCategories([...selectedCategories, cat]);
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all border cursor-pointer ${isChecked ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-bold' : 'bg-white border-gray-100 text-gray-600 hover:bg-gray-50'}`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">สีสินค้า (ในระบบ)</h4>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {allAvailableColors.map(color => {
                    const isChecked = selectedColors.includes(color);
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => {
                          if (isChecked) {
                            setSelectedColors(selectedColors.filter(c => c !== color));
                          } else {
                            setSelectedColors([...selectedColors, color]);
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all border cursor-pointer ${isChecked ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-bold' : 'bg-white border-gray-100 text-gray-600 hover:bg-gray-50'}`}
                      >
                        {color}
                      </button>
                    );
                  })}
                  {allAvailableColors.length === 0 && (
                    <span className="text-xs text-gray-400">ไม่มีข้อมูลสี</span>
                  )}
                </div>
              </div>

              {/* Sizes checklist */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">ไซส์สินค้า (S/M/L)</h4>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {allAvailableSizes.map(sz => {
                    const isChecked = selectedSizes.includes(sz.toUpperCase());
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          if (isChecked) {
                            setSelectedSizes(selectedSizes.filter(s => s !== sz.toUpperCase()));
                          } else {
                            setSelectedSizes([...selectedSizes, sz.toUpperCase()]);
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all border cursor-pointer ${isChecked ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-bold' : 'bg-white border-gray-100 text-gray-600 hover:bg-gray-50'}`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sizing Range & Stock */}
              <div className="space-y-4">
                {/* Stock Status */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">สถานะสต็อก</h4>
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { id: 'all', label: 'ทั้งหมด' },
                      { id: 'inStock', label: 'มีของอยู่' },
                      { id: 'lowStock', label: 'สต็อกน้อย (<10)' },
                      { id: 'outOfStock', label: 'สินค้าหมด' }
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStockStatus(opt.id)}
                        className={`px-2 py-1.5 rounded-lg text-[10px] font-bold transition-all text-center border cursor-pointer ${stockStatus === opt.id ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs' : 'bg-white border-gray-100 text-gray-600 hover:bg-gray-50'}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dimension range input */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">กรอกสัดส่วน (เช่น 23.5 ถึง 25.5)</h4>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="ต่ำสุด"
                      value={minDimension}
                      onChange={(e) => setMinDimension(e.target.value)}
                      className="w-full bg-white text-gray-950 text-xs px-2.5 py-1.5 rounded-lg border border-gray-100 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-semibold placeholder-gray-400"
                    />
                    <span className="text-gray-400 text-xs shrink-0">ถึง</span>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="สูงสุด"
                      value={maxDimension}
                      onChange={(e) => setMaxDimension(e.target.value)}
                      className="w-full bg-white text-gray-950 text-xs px-2.5 py-1.5 rounded-lg border border-gray-100 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-semibold placeholder-gray-400"
                    />
                  </div>
                </div>
              </div>

              {/* Price range */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">ช่วงราคาขาย (บาท)</h4>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    placeholder="Min"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    className="w-full bg-white text-gray-950 text-xs px-2.5 py-1.5 rounded-lg border border-gray-100 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-semibold placeholder-gray-400"
                  />
                  <span className="text-gray-400 text-xs">-</span>
                  <input
                    type="number"
                    placeholder="Max"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    className="w-full bg-white text-gray-950 text-xs px-2.5 py-1.5 rounded-lg border border-gray-100 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-semibold placeholder-gray-400"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Product Display View (ITEM Card Grid or Traditional Table) */}
      {viewMode === 'card' ? (
        <div className="space-y-6">
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center text-gray-400 border border-gray-100 shadow-xs">
              <Package className="w-12 h-12 text-gray-200 mx-auto mb-3 animate-bounce" />
              <p className="text-sm font-semibold text-gray-600">ไม่พบสินค้าในระบบ</p>
              <p className="text-xs text-gray-400 mt-1">ลองเปลี่ยนคำค้นหาหรือตัวกรอง หรือเพิ่มสินค้าชิ้นใหม่</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {filteredProducts.map((p) => {
                const dynamicImage = getProductDisplayImage(p, search);
                const totalStock = getProductTotalStock(p);
                const isLowStock = totalStock < 10;

                return (
                  <div key={p.id} className="bg-white rounded-2xl border border-gray-100 shadow-xs hover:shadow-md transition-all p-5 flex flex-col space-y-4">
                    {/* Upper Area: Info and Main Image */}
                    <div className="flex gap-4 items-start">
                      <img 
                        src={dynamicImage} 
                        alt={p.name} 
                        referrerPolicy="no-referrer"
                        className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl object-cover border border-gray-100 shrink-0 bg-slate-50 transition-all duration-300" 
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-[11px] text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                            {p.code}
                          </span>
                          <span className="text-[10px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md font-semibold">
                            {p.category}
                          </span>
                          {p.qrValue && (
                            <span className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md font-mono font-bold flex items-center gap-1 border border-indigo-100/60 shadow-3xs">
                              <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-pulse"></span>
                              QR: {p.qrValue}
                            </span>
                          )}
                        </div>
                        <h3 className="font-extrabold text-gray-900 text-sm sm:text-base leading-snug line-clamp-2" title={p.name}>
                          {p.name}
                        </h3>
                        <div className="flex items-baseline gap-2 pt-0.5">
                          <span className="font-black text-base text-indigo-600">{formatTHB(p.price)}</span>
                          <span className="text-[11px] font-bold text-gray-400">ทุน: {formatTHB(p.cost)}</span>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-500 pt-0.5 font-medium">
                          <span>ขายแล้ว: <strong className="text-emerald-600 font-bold">{p.totalSold} ชิ้น</strong></span>
                          <span>คงเหลือทั้งหมด: <strong className={`${isLowStock ? 'text-rose-600' : 'text-slate-700'} font-bold`}>{totalStock} ชิ้น</strong></span>
                        </div>
                      </div>
                    </div>

                    {/* Divider */}
                    <div className="border-t border-gray-100"></div>

                    {/* Proportion/Sizing Stock Grid per Color Variant */}
                    <div className="space-y-3 flex-1">
                      <h4 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-indigo-500" /> สัดส่วนเสื้อผ้า & สต็อกพร้อมส่งตามเฉดสี
                      </h4>
                      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                        {p.variants.map((v, vIdx) => (
                          <div key={v.color} className="bg-slate-50/70 p-2.5 rounded-xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            {/* Color display & mini thumbnail */}
                            <div className="flex items-center gap-2 min-w-[120px]">
                              {v.imageUrl ? (
                                <img 
                                  src={v.imageUrl} 
                                  alt={v.color} 
                                  className="w-7 h-7 rounded object-cover border border-slate-200 shrink-0 shadow-3xs"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded bg-indigo-50 border border-indigo-100 flex items-center justify-center text-xs shrink-0 font-bold">🎨</div>
                              )}
                              <div className="min-w-0">
                                <p className="font-bold text-gray-800 text-xs truncate leading-tight">{v.color}</p>
                                {v.colorCode && (
                                  <span className="font-mono text-[9px] text-indigo-600 bg-indigo-50/60 border border-indigo-100/50 px-1.5 py-0.2 rounded font-bold">
                                    {v.colorCode}
                                  </span>
                                )}
                              </div>
                            </div>
                            
                            {/* Sizes with direct stock +/- controls */}
                            <div className="flex flex-wrap gap-1.5 flex-1 justify-start sm:justify-end">
                              {(v.sizes || []).map((sz, szIdx) => {
                                const isOut = sz.stock === 0;
                                const isLow = sz.stock < 3 && sz.stock > 0;
                                return (
                                  <div 
                                    key={szIdx} 
                                    className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] font-bold transition-all ${
                                      isOut 
                                        ? 'bg-rose-50/30 border-rose-100/40 text-rose-300' 
                                        : isLow 
                                          ? 'bg-amber-50 border-amber-200 text-amber-700' 
                                          : 'bg-white border-gray-100 text-gray-700 shadow-3xs'
                                    }`}
                                  >
                                    <div className="text-left leading-tight">
                                      <span className="font-bold block text-gray-900">{sz.size}</span>
                                      {sz.dimension && <span className="text-[8px] text-gray-400 block -mt-0.5">{sz.dimension}</span>}
                                    </div>
                                    
                                    {/* Direct stock increments inside the badge */}
                                    <div className="flex items-center gap-1 ml-1.5 border-l border-gray-100 pl-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleQuickStockSave(p, vIdx, szIdx, -1)}
                                        disabled={sz.stock <= 0}
                                        className="w-3.5 h-3.5 bg-slate-100 hover:bg-slate-200 text-gray-600 hover:text-gray-900 rounded-sm flex items-center justify-center font-black disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                      >
                                        -
                                      </button>
                                      <span className="font-mono font-bold text-gray-800 min-w-[12px] text-center text-[11px]">{sz.stock}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleQuickStockSave(p, vIdx, szIdx, 1)}
                                        className="w-3.5 h-3.5 bg-slate-100 hover:bg-slate-200 text-gray-600 hover:text-gray-900 rounded-sm flex items-center justify-center font-black cursor-pointer"
                                      >
                                        +
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Divider */}
                    <div className="border-t border-gray-100"></div>

                    {/* Lower Area Actions */}
                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="text-[10px] text-gray-400 font-mono">ID: {p.id.substring(0, 10)}</span>
                      <div className="flex items-center gap-2">
                        {onSelectProductForCaption && (
                          <button 
                            type="button"
                            onClick={() => onSelectProductForCaption(p)}
                            title="สร้างคำโปรยด้วย AI"
                            className="p-2 hover:bg-indigo-50 text-indigo-600 rounded-xl transition-all cursor-pointer flex items-center gap-1 font-bold text-xs"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>แคปชั่น AI</span>
                          </button>
                        )}
                        <button 
                          type="button"
                          onClick={() => handleOpenEditModal(p)}
                          className="p-2 hover:bg-gray-50 text-gray-600 hover:text-indigo-600 rounded-xl transition-all cursor-pointer flex items-center gap-1 font-bold text-xs border border-gray-100 bg-white"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>แก้ไข</span>
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleDeleteProduct(p)}
                          className="p-2 hover:bg-rose-50 text-gray-500 hover:text-rose-600 rounded-xl transition-all cursor-pointer flex items-center gap-1 font-bold text-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ลบ</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Desktop Products Table */
        <div className="bg-white rounded-2xl shadow-xs border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500 uppercase font-semibold">
                  <th className="py-4 px-5">รูปสินค้า & รหัส</th>
                  <th className="py-4 px-4">ชื่อแบบเสื้อผ้า</th>
                  <th className="py-4 px-4 text-right">ราคาขาย</th>
                  <th className="py-4 px-4 text-right">ทุนสินค้า</th>
                  <th className="py-4 px-4 text-center">คลังสะสม / รวมสต็อก</th>
                  <th className="py-4 px-4 text-center">ขายแล้ว</th>
                  <th className="py-4 px-5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-gray-400 text-sm">
                      <Package className="w-12 h-12 text-gray-200 mx-auto mb-2" />
                      ไม่พบสินค้าในระบบ ค้นหาคำอื่นหรือลองสร้างสินค้าใหม่
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const isExpanded = expandedRowId === p.id;
                    const totalStock = getProductTotalStock(p);
                    const isLowStock = totalStock < 10;
                    const dynamicImage = getProductDisplayImage(p, search);

                    return (
                      <React.Fragment key={p.id}>
                        <tr className="hover:bg-gray-50/50 transition-colors text-sm text-gray-800">
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-3">
                              <img 
                                src={dynamicImage} 
                                alt={p.name} 
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-lg object-cover bg-gray-50 border border-gray-100" 
                              />
                              <div className="space-y-0.5">
                                <span className="font-mono font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded text-xs">
                                  {p.code}
                                </span>
                                <p className="text-[11px] text-gray-400">{p.category}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-medium max-w-xs truncate">{p.name}</td>
                          <td className="py-3 px-4 text-right font-bold text-gray-900">{formatTHB(p.price)}</td>
                          <td className="py-3 px-4 text-right font-medium text-gray-400">{formatTHB(p.cost)}</td>
                          <td className="py-3 px-4 text-center">
                            <button 
                              type="button"
                              onClick={() => setExpandedRowId(isExpanded ? null : p.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full cursor-pointer hover:bg-gray-100 transition-all border"
                              style={{
                                borderColor: isLowStock ? '#fee2e2' : '#f1f5f9',
                                backgroundColor: isLowStock ? '#fef2f2' : '#f8fafc',
                                color: isLowStock ? '#b91c1c' : '#334155'
                              }}
                            >
                              <Package className="w-3.5 h-3.5" /> {totalStock} ชิ้น
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-emerald-600">{p.totalSold} ชิ้น</td>
                          <td className="py-3 px-5">
                            <div className="flex items-center justify-end gap-2">
                              {onSelectProductForCaption && (
                                <button 
                                  type="button"
                                  onClick={() => onSelectProductForCaption(p)}
                                  title="สร้างคำโปรยด้วย AI"
                                  className="p-2 hover:bg-indigo-50 text-indigo-600 rounded-lg transition-colors cursor-pointer"
                                >
                                  <Sparkles className="w-4 h-4" />
                                </button>
                              )}
                              <button 
                                type="button"
                                onClick={() => handleOpenEditModal(p)}
                                className="p-2 hover:bg-gray-100 text-gray-500 hover:text-indigo-600 rounded-lg transition-all cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button 
                                type="button"
                                onClick={() => handleDeleteProduct(p)}
                                className="p-2 hover:bg-rose-50 text-gray-500 hover:text-rose-600 rounded-lg transition-all cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Stock Breakdown Expanded Row */}
                        {isExpanded && (
                          <tr className="bg-slate-50/50">
                            <td colSpan={7} className="px-5 py-4 border-t border-b border-gray-100">
                              <div className="bg-white rounded-xl p-4 border border-slate-100 space-y-3">
                                <h4 className="text-xs font-bold text-gray-600 uppercase tracking-wider flex items-center gap-1.5">
                                  <Sliders className="w-3.5 h-3.5 text-indigo-500" /> สต็อกสินค้าแยกตาม สี และ ไซส์ (กด +/- เพื่อบันทึกสต็อกทันที)
                                </h4>
                                <div className="space-y-4 divide-y divide-slate-100">
                                  {p.variants.map((v, vIdx) => (
                                    <div key={v.color} className="pt-3 first:pt-0 flex flex-col gap-2.5 text-xs">
                                      <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                          {v.imageUrl && (
                                            <img 
                                              src={v.imageUrl} 
                                              alt={v.color} 
                                              className="w-6 h-6 rounded object-cover border border-slate-200"
                                              referrerPolicy="no-referrer"
                                            />
                                          )}
                                          <span className="font-bold text-gray-700">
                                            🎨 {v.color} {v.colorCode ? <span className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-mono text-[11px] ml-1">รหัสสี/ลาย: {v.colorCode}</span> : null}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                                        {(v.sizes || []).map((sz, szIdx) => {
                                          const count = sz.stock;
                                          return (
                                            <div key={szIdx} className="bg-slate-50 p-2.5 rounded-lg border border-slate-100 space-y-1.5">
                                              <div className="flex items-center justify-between">
                                                <span className="text-xs font-bold text-indigo-700 block">{sz.size}</span>
                                                {sz.dimension && (
                                                  <span className="text-[10px] text-gray-500 bg-slate-200/60 px-1 rounded font-semibold">{sz.dimension}</span>
                                                )}
                                              </div>
                                              {sz.sku && (
                                                <div className="text-[10px] font-mono text-gray-400 bg-white border border-gray-100 rounded px-1 text-center truncate" title={sz.sku}>
                                                  SKU: {sz.sku}
                                                </div>
                                              )}
                                              <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-dashed border-slate-200">
                                                <button 
                                                  type="button"
                                                  onClick={() => handleQuickStockSave(p, vIdx, szIdx, -1)}
                                                  disabled={count <= 0}
                                                  className="w-5 h-5 rounded-sm bg-white border border-slate-200 flex items-center justify-center text-gray-500 hover:bg-gray-100 font-bold hover:text-gray-900 disabled:opacity-40 cursor-pointer"
                                                >
                                                  -
                                                </button>
                                                <span className="font-mono font-bold text-gray-800 text-xs">{count}</span>
                                                <button 
                                                  type="button"
                                                  onClick={() => handleQuickStockSave(p, vIdx, szIdx, 1)}
                                                  className="w-5 h-5 rounded-sm bg-white border border-slate-200 flex items-center justify-center text-gray-500 hover:bg-gray-100 font-bold hover:text-gray-900 cursor-pointer"
                                                >
                                                  +
                                                </button>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit clothing Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl border border-gray-100 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-gray-50 px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-indigo-600" />
                {isEditing ? "แก้ไขแบบเสื้อผ้าและสต็อก" : "สร้างแบบเสื้อผ้าใหม่"}
              </h3>
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveProduct}>
              <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
                {/* Standard Inputs */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">รหัสของแบรนด์ *</label>
                    <input 
                      type="text" 
                      required
                      placeholder="เช่น R, TS"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm px-3.5 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono font-bold uppercase transition-all"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ชื่อแบบเสื้อผ้า *</label>
                    <input 
                      type="text" 
                      required
                      placeholder="เช่น เสื้อยืดลายปัก รุ่น Classic"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm px-3.5 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-medium transition-all"
                    />
                  </div>
                </div>

                {/* QR Code Value Input & Randomizer */}
                <div className="bg-indigo-50/40 p-4 rounded-xl border border-indigo-100/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-indigo-900 uppercase tracking-wider">รหัสสำหรับสร้าง QR Code (QR Code Data)</label>
                    <span className="text-[10px] text-indigo-500 font-semibold">ใช้สร้าง QR Code ลงบนรูปภาพโพสต์ และใช้ค้นหาด่วน</span>
                  </div>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      placeholder="กรอกรหัส หรือกดสุ่มด้านขวา เช่น TS-554100"
                      value={qrValue}
                      onChange={(e) => setQrValue(e.target.value)}
                      className="flex-1 bg-white border border-indigo-200 text-gray-900 text-sm px-3.5 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 font-mono font-bold transition-all"
                    />
                    <button
                      type="button"
                      onClick={generateRandomQRValue}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> สุ่มรหัส QR
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">หมวดหมู่ (พิมพ์กรอกเองได้) *</label>
                    <input 
                      type="text" 
                      required
                      placeholder="เช่น เสื้อยืด, เดรส"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm px-3.5 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-medium transition-all"
                    />
                    {/* Quick recommended category tags */}
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {DEFAULT_CATEGORIES.map(catTag => (
                        <button
                          key={catTag}
                          type="button"
                          onClick={() => setCategory(catTag)}
                          className="bg-gray-100 hover:bg-indigo-50 text-gray-600 hover:text-indigo-700 text-[10px] font-bold px-1.5 py-0.5 rounded transition-colors"
                        >
                          + {catTag}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ราคาขายหน้าเพจ *</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-bold">฿</span>
                      <input 
                        type="number" 
                        required
                        placeholder="290"
                        value={price || ''}
                        onChange={(e) => setPrice(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm pl-8 pr-4 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-bold transition-all"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">ต้นทุนสินค้า (เพื่อคำนวณกำไร)</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-bold">฿</span>
                      <input 
                        type="number" 
                        placeholder="120"
                        value={cost || ''}
                        onChange={(e) => setCost(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm pl-8 pr-4 py-2 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-semibold text-gray-500 transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">อัพโหลดรูปภาพหลักของสินค้า *</label>
                  <div className="flex flex-col md:flex-row gap-4">
                    {/* Upload Box */}
                    <div className="flex-1">
                      <label className="group flex flex-col items-center justify-center border-2 border-dashed border-slate-200 hover:border-indigo-400 bg-slate-50 hover:bg-indigo-50/10 rounded-2xl p-6 text-center cursor-pointer transition-all duration-200">
                        <Upload className="w-8 h-8 text-slate-400 group-hover:text-indigo-500 mb-2 transition-colors" />
                        <span className="text-xs font-bold text-slate-700 group-hover:text-indigo-600 block">คลิกเพื่ออัพโหลดรูปภาพหลัก</span>
                        <span className="text-[10px] text-slate-400 mt-1 block">รองรับไฟล์ภาพ PNG, JPG, JPEG</span>
                        <input 
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              try {
                                const compressed = await compressImage(file, 800, 0.7);
                                setImageUrl(compressed);
                              } catch (err) {
                                console.error("Error compressing image:", err);
                                alert("บีบอัดรูปภาพล้มเหลว: " + (err instanceof Error ? err.message : String(err)));
                              }
                            }
                          }}
                        />
                      </label>
                    </div>

                    {/* Preview Box */}
                    <div className="w-full md:w-56 flex flex-col items-center justify-center bg-slate-50 border border-slate-100 rounded-2xl p-4 text-center min-h-[140px] relative">
                      {imageUrl ? (
                        <div className="space-y-3 w-full">
                          <div className="relative mx-auto w-24 h-24">
                            <img 
                              src={imageUrl} 
                              alt="Preview" 
                              className="w-full h-full rounded-xl object-cover bg-white border border-slate-200 shadow-sm" 
                              referrerPolicy="no-referrer"
                            />
                            <button
                              type="button"
                              onClick={() => setImageUrl('')}
                              className="absolute -top-1.5 -right-1.5 bg-rose-500 hover:bg-rose-600 text-white p-1 rounded-full shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
                              title="ลบรูปภาพ"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-md inline-block">พร้อมใช้งาน</p>
                        </div>
                      ) : (
                        <div className="space-y-1 text-slate-400">
                          <Image className="w-8 h-8 mx-auto text-slate-300" />
                          <p className="text-[11px] font-medium leading-relaxed">ยังไม่มีรูปภาพหลัก<br/>ระบบจะใช้รูปภาพเริ่มต้น</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">คำบรรยายเสื้อผ้า / จุดเด่น (สตรีมไลฟ์)</label>
                  <textarea 
                    rows={2}
                    placeholder="เช่น ผ้าฝ้ายลินิน นิ่มสบาย ทรงปล่อย ไม่ติดสะโพก ดีไซน์คอวีปาด สไตล์น่ารัก"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-100 focus:bg-white text-gray-900 text-sm px-3.5 py-2.5 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all"
                  />
                </div>

                {/* Color Variants and Size Stock Initialization Section */}
                <div className="space-y-4 pt-4 border-t border-gray-100">
                  <div>
                    <h4 className="text-sm font-bold text-gray-800">จัดการสี สัดส่วน และสต็อกสินค้า</h4>
                    <p className="text-xs text-gray-400">เพิ่มเฉดสี และกำหนดไซส์ ขนาดเสื้อผ้าสัดส่วน และสต็อกอย่างอิสระ</p>
                  </div>

                  {/* Add Color Fields */}
                  <div className="flex flex-col sm:flex-row sm:items-end gap-3 bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <div className="flex-1">
                      <label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase tracking-wider">ชื่อสี (เช่น สีขาวลายดาว, สีดำพื้น)</label>
                      <input 
                        type="text" 
                        placeholder="เช่น สีชมพู หรือ สีส้มพีช"
                        value={newColorName}
                        onChange={(e) => setNewColorName(e.target.value)}
                        className="w-full bg-white text-gray-900 placeholder-gray-400 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-semibold"
                      />
                    </div>
                    <div className="sm:w-36">
                      <label className="block text-[10px] font-bold text-gray-500 mb-1 uppercase tracking-wider">รหัสสีและลาย (เช่น WH1, BK1)</label>
                      <input 
                        type="text" 
                        placeholder="เช่น WH1"
                        value={newColorCode}
                        onChange={(e) => setNewColorCode(e.target.value.toUpperCase())}
                        className="w-full bg-white text-gray-900 placeholder-gray-400 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-mono font-bold"
                      />
                    </div>
                    <button 
                      type="button"
                      onClick={handleAddColorVariant}
                      className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg cursor-pointer flex items-center justify-center gap-1.5 shadow-xs text-xs font-bold h-9 self-end"
                    >
                      <Plus className="w-3.5 h-3.5" /> เพิ่มเฉดสีใหม่
                    </button>
                  </div>

                  {/* Render Existing Color Cards */}
                  <div className="space-y-4">
                    {variants.map((v, vIdx) => (
                      <div key={vIdx} className="bg-slate-50/50 p-4 rounded-xl border border-slate-200/60 space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200/50 pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-500 uppercase">รายละเอียดสี:</span>
                            <input 
                              type="text"
                              value={v.color}
                              required
                              onChange={(e) => {
                                const updated = [...variants];
                                updated[vIdx].color = e.target.value;
                                setVariants(updated);
                              }}
                              placeholder="ชื่อสี"
                              className="bg-white border border-slate-200 text-xs font-semibold px-2 py-1 rounded text-slate-800 focus:ring-1 focus:ring-indigo-500 max-w-[130px]"
                            />
                            <input 
                              type="text"
                              value={v.colorCode || ''}
                              placeholder="รหัส เช่น WH1"
                              onChange={(e) => {
                                const updated = [...variants];
                                const codeVal = e.target.value.toUpperCase();
                                updated[vIdx].colorCode = codeVal;
                                // Auto refresh SKUs for this color's sizes
                                if (updated[vIdx].sizes) {
                                  updated[vIdx].sizes.forEach(sz => {
                                    sz.sku = `${code}${codeVal}${sz.size.toUpperCase()}`;
                                  });
                                }
                                setVariants(updated);
                              }}
                              className="bg-white border border-slate-200 font-mono font-bold text-xs px-2 py-1 rounded text-slate-800 focus:ring-1 focus:ring-indigo-500 max-w-[90px]"
                            />
                            {/* Color variant Image Upload */}
                            <div className="flex items-center gap-2">
                              {v.imageUrl ? (
                                <div className="flex items-center gap-2 bg-white px-2 py-1 rounded-lg border border-slate-200">
                                  <img 
                                    src={v.imageUrl} 
                                    alt={v.color} 
                                    className="w-7 h-7 rounded-md object-cover border border-slate-100 shrink-0" 
                                    referrerPolicy="no-referrer"
                                  />
                                  <span className="text-[10px] font-bold text-emerald-600">มีรูปประจำเฉดสี</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = [...variants];
                                      updated[vIdx].imageUrl = '';
                                      setVariants(updated);
                                    }}
                                    className="text-rose-500 hover:text-rose-700 p-0.5 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                                    title="ลบรูปประจำเฉดสี"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <label className="inline-flex items-center gap-1 bg-white border border-slate-200 hover:border-indigo-400 hover:text-indigo-600 text-slate-500 text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer transition-all shrink-0">
                                  <Upload className="w-3.5 h-3.5 text-slate-400" />
                                  <span>อัพโหลดรูปภาพเฉดสีนี้</span>
                                  <input 
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        try {
                                          const compressed = await compressImage(file, 800, 0.7);
                                          const updated = [...variants];
                                          updated[vIdx].imageUrl = compressed;
                                          setVariants(updated);
                                        } catch (err) {
                                          console.error("Error compressing image:", err);
                                          alert("บีบอัดรูปภาพล้มเหลว: " + (err instanceof Error ? err.message : String(err)));
                                        }
                                      }
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          </div>
                          <button 
                            type="button" 
                            onClick={() => handleRemoveColorVariant(vIdx)}
                            disabled={variants.length <= 1}
                            className="text-xs font-bold text-rose-500 hover:text-rose-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> ลบสีนี้
                          </button>
                        </div>

                        {/* Size rows for this variant */}
                        <div className="space-y-2">
                          <div className="grid grid-cols-12 gap-2 text-[10px] font-bold text-gray-400 uppercase px-1">
                            <div className="col-span-3">ไซส์ (เช่น S, XL, อก44)</div>
                            <div className="col-span-3">ขนาดสัดส่วน (เช่น 23.5*30)</div>
                            <div className="col-span-2 text-center">คลังเริ่มต้น</div>
                            <div className="col-span-3">รหัส SKU</div>
                            <div className="col-span-1"></div>
                          </div>

                          {(v.sizes || []).map((sz, szIdx) => (
                            <div key={szIdx} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-100 shadow-2xs">
                              <div className="col-span-3">
                                <input 
                                  type="text" 
                                  required
                                  placeholder="เช่น S, XL, 38"
                                  value={sz.size}
                                  onChange={(e) => handleSizeRowChange(vIdx, szIdx, 'size', e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-100 rounded px-2 py-1.5 text-xs text-gray-800 focus:bg-white font-bold"
                                />
                              </div>
                              <div className="col-span-3">
                                <input 
                                  type="text" 
                                  placeholder="เช่น 24*29.5"
                                  value={sz.dimension || ''}
                                  onChange={(e) => handleSizeRowChange(vIdx, szIdx, 'dimension', e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-100 rounded px-2 py-1.5 text-xs text-gray-800 focus:bg-white font-medium"
                                />
                              </div>
                              <div className="col-span-2">
                                <input 
                                  type="number" 
                                  required
                                  value={sz.stock}
                                  onChange={(e) => handleSizeRowChange(vIdx, szIdx, 'stock', e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-100 rounded px-1.5 py-1.5 text-xs text-slate-800 text-center font-bold focus:bg-white"
                                />
                              </div>
                              <div className="col-span-3">
                                <input 
                                  type="text" 
                                  placeholder="SKU"
                                  value={sz.sku || ''}
                                  onChange={(e) => handleSizeRowChange(vIdx, szIdx, 'sku', e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-100 rounded px-2 py-1.5 text-xs text-slate-600 font-mono font-bold focus:bg-white"
                                />
                              </div>
                              <div className="col-span-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSizeRow(vIdx, szIdx)}
                                  className="p-1 hover:bg-rose-50 text-rose-500 rounded transition-all cursor-pointer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Add Size row button */}
                        <button
                          type="button"
                          onClick={() => handleAddSizeRow(vIdx)}
                          className="w-full py-1.5 border border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/20 text-indigo-600 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-all cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> เพิ่มขนาด / ไซส์เสื้อยืดอื่นเพิ่มเติมในสีนี้
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="bg-gray-50 px-6 py-4 border-t border-gray-100 flex items-center justify-end gap-3">
                <button 
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-white hover:bg-gray-100 text-gray-600 rounded-xl font-semibold text-sm border border-gray-200 transition-all cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button 
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-sm shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  บันทึกสินค้า
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Custom Delete Confirmation Modal */}
      {/* Product Delete Confirmation */}
      {productToDelete && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 text-center space-y-4">
              <div className="w-12 h-12 bg-rose-50 rounded-full flex items-center justify-center mx-auto text-rose-500 animate-pulse">
                <Trash2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-gray-900">ยืนยันการลบสินค้า?</h3>
                <p className="text-xs text-gray-500 font-medium px-4 leading-relaxed">
                  คุณแน่ใจหรือไม่ว่าต้องการลบสินค้า <span className="font-bold text-gray-800">[{productToDelete.code}] {productToDelete.name}</span> ออกจากระบบอย่างถาวร? ข้อมูลสต็อกทั้งหมดของสินค้านี้จะถูกลบออกและไม่สามารถกู้คืนได้
                </p>
              </div>
            </div>
            <div className="bg-gray-50 px-6 py-4 flex items-center justify-center gap-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setProductToDelete(null)}
                className="px-4 py-2 bg-white hover:bg-gray-100 text-gray-700 rounded-xl font-bold text-xs border border-gray-200 transition-all cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={confirmDeleteProduct}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-xs hover:shadow-sm transition-all cursor-pointer"
              >
                ยืนยันลบสินค้า
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import / Export Stock Modal */}
      {isImportExportOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8">
            {/* Modal Header */}
            <div className="bg-slate-50 px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-gray-900">จัดการสต็อกสินค้าผ่าน Excel / Google Sheets</h3>
              </div>
              <button 
                onClick={() => {
                  setIsImportExportOpen(false);
                  setImportPreviewList([]);
                }}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              {/* Instructions Guide */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-indigo-50/50 p-4 rounded-xl border border-indigo-100/60">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full uppercase">ขั้นตอนที่ 1</span>
                  <h4 className="text-xs font-bold text-gray-800">ส่งออกข้อมูลสต็อกเดิม</h4>
                  <p className="text-[11px] text-gray-500 leading-relaxed">คลิกปุ่ม "ส่งออกรายงานสต็อก" เพื่อนำไฟล์ CSV ปัจจุบันของร้านค้าทั้งหมดไปเปิดใน Excel หรือ Google Sheets</p>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full uppercase">ขั้นตอนที่ 2</span>
                  <h4 className="text-xs font-bold text-gray-800">แก้ไขจำนวนสต็อก</h4>
                  <p className="text-[11px] text-gray-500 leading-relaxed">แก้ไขตัวเลขในคอลัมน์ **"Stock (จำนวนสต็อก)"** (หรือคุณสามารถปรับราคาขาย, ต้นทุน และสัดส่วน ได้เช่นกัน)</p>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full uppercase">ขั้นตอนที่ 3</span>
                  <h4 className="text-xs font-bold text-gray-800">ลากไฟล์มาอัพเดท</h4>
                  <p className="text-[11px] text-gray-500 leading-relaxed">ลากหรือเลือกไฟล์ CSV ตัวที่แก้ไขแล้วมาวางที่นี่ ระบบจะแสดงรายการที่เปลี่ยนแปลงให้ตรวจก่อนเซฟจริง</p>
                </div>
              </div>

              {/* Action Area (Export & Dropzone) */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                {/* Export Column */}
                <div className="md:col-span-5 border rounded-xl p-5 flex flex-col justify-between space-y-4 bg-slate-50/50">
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1">
                      <Download className="w-3.5 h-3.5 text-indigo-600" /> ส่งออกไฟล์คลังปัจจุบัน
                    </h4>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      สร้างไฟล์เทมเพลตสต็อกล่าสุดที่มีสินค้าทุกรหัส ทุกสี และทุกขนาดของคุณ เพื่อนำไปรีเช็คสต็อก หรือแก้ไขได้สะดวกและถูกต้องที่สุด
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportStock}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-3xs"
                  >
                    <Download className="w-4 h-4" /> ส่งออกรายงานสต็อกสินค้า (.csv)
                  </button>
                </div>

                {/* Import Column (Drag and Drop Zone) */}
                <div className="md:col-span-7">
                  <label className="border-2 border-dashed border-gray-200 hover:border-indigo-400 rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all bg-white hover:bg-indigo-50/20 h-full min-h-40">
                    <input 
                      type="file" 
                      accept=".csv" 
                      className="hidden" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImportCSV(file);
                      }}
                    />
                    <Upload className="w-8 h-8 text-gray-400 mb-2" />
                    <span className="text-xs font-bold text-gray-700">ลากไฟล์ CSV มาวาง หรือ คลิกเพื่อเลือกไฟล์</span>
                    <span className="text-[10px] text-gray-400 mt-1">เฉพาะไฟล์ .csv ที่ดาวน์โหลดจากระบบเท่านั้น</span>
                  </label>
                </div>
              </div>

              {/* Preview List Table of Changes */}
              {importPreviewList.length > 0 && (
                <div className="space-y-3.5 border-t pt-5 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Database className="w-4 h-4 text-amber-500" /> รายการความเปลี่ยนแปลงที่ตรวจพบ ({importPreviewList.length} รายการ)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setImportPreviewList([])}
                      className="text-xs font-bold text-rose-500 hover:text-rose-600 cursor-pointer"
                    >
                      ล้างรายการพรีวิว
                    </button>
                  </div>

                  <div className="border rounded-xl overflow-hidden max-h-60 overflow-y-auto bg-slate-50">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-gray-100 border-b font-bold text-gray-600">
                          <th className="py-2.5 px-3">ชื่อสินค้า</th>
                          <th className="py-2.5 px-3">สี/ไซส์</th>
                          <th className="py-2.5 px-3 text-center">สัดส่วนเดิม ➜ ใหม่</th>
                          <th className="py-2.5 px-3 text-center">ต้นทุนเดิม ➜ ใหม่</th>
                          <th className="py-2.5 px-3 text-center">ราคาเดิม ➜ ใหม่</th>
                          <th className="py-2.5 px-3 text-right">สต็อกเดิม ➜ ใหม่</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {importPreviewList.map((item, idx) => {
                          const isStockChanged = item.oldStock !== item.newStock;
                          const isCostChanged = item.newCost !== undefined && item.oldCost !== item.newCost;
                          const isPriceChanged = item.newPrice !== undefined && item.oldPrice !== item.newPrice;
                          const isDimChanged = item.dimension !== undefined;

                          return (
                            <tr key={idx} className="hover:bg-indigo-50/30 transition-all text-gray-700">
                              <td className="py-2.5 px-3 font-medium truncate max-w-[150px]">
                                {item.productName}
                              </td>
                              <td className="py-2.5 px-3 font-semibold">
                                <span className="bg-gray-200/70 px-1.5 py-0.5 rounded-sm mr-1">{item.color}</span>
                                <span className="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded-sm font-bold font-mono">{item.size}</span>
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono">
                                {isDimChanged ? (
                                  <span className="text-amber-700 font-semibold">{item.dimension}</span>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono">
                                {isCostChanged ? (
                                  <span className="text-rose-600 font-semibold">{item.oldCost} ➜ {item.newCost}</span>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono">
                                {isPriceChanged ? (
                                  <span className="text-emerald-600 font-semibold">{item.oldPrice} ➜ {item.newPrice}</span>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold">
                                {isStockChanged ? (
                                  <span className="text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                                    {item.oldStock} ➜ {item.newStock}
                                  </span>
                                ) : (
                                  <span className="text-gray-400">{item.oldStock}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex gap-2.5 justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setIsImportExportOpen(false);
                        setImportPreviewList([]);
                      }}
                      className="px-4 py-2 bg-white hover:bg-gray-50 text-gray-700 border rounded-xl font-bold text-xs cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="button"
                      disabled={isImportingLoading}
                      onClick={handleApplyImportUpdates}
                      className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 text-white rounded-xl font-bold text-xs cursor-pointer flex items-center gap-1.5 shadow-sm shadow-indigo-200"
                    >
                      {isImportingLoading ? (
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      ยืนยันอัพเดททั้งหมดลงระบบคลังสินค้า
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

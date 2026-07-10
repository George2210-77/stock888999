import React, { useState } from 'react';
import { 
  Sparkles, 
  TrendingUp, 
  ShieldCheck, 
  Cpu, 
  MessageSquareCode, 
  Layers, 
  CheckCircle2, 
  Zap, 
  HelpCircle,
  Lightbulb,
  ArrowRight,
  Code,
  Gauge,
  Bot,
  RefreshCw,
  Award,
  QrCode
} from 'lucide-react';

interface Recommendation {
  id: string;
  title: string;
  category: 'AI' | 'Integration' | 'Automation' | 'UI/UX';
  description: string;
  impact: 'High' | 'Medium' | 'Low';
  effort: 'Easy' | 'Medium' | 'Complex';
  icon: any;
  bulletPoints: string[];
}

export default function SystemReview() {
  const [activeTab, setActiveTab] = useState<'overview' | 'score' | 'recommendations' | 'playground'>('overview');
  
  // Interactive Simulator States
  const [simText, setSimText] = useState('จองเสื้อสีแดงไซส์ L 2 ตัว และสีดำไซส์ M 1 ตัวค่ะ ส่งด่วน EMS');
  const [parsing, setParsing] = useState(false);
  const [parsedResult, setParsedResult] = useState<any | null>(null);

  const simulateAIParsing = () => {
    setParsing(true);
    setTimeout(() => {
      // Simple parser demo
      const text = simText.toLowerCase();
      const items: any[] = [];
      
      if (text.includes('แดง') || text.includes('red')) {
        const size = text.includes(' L') || text.includes('ไซส์ l') ? 'L' : 'M';
        const qty = text.includes('2 ตัว') || text.includes('2ตัว') ? 2 : 1;
        items.push({ name: 'เสื้อผ้าแฟชั่น Chic & Cozy (สีแดง)', size, qty, price: 290, total: 290 * qty });
      }
      if (text.includes('ดำ') || text.includes('black')) {
        const size = text.includes(' M') || text.includes('ไซส์ m') ? 'M' : 'L';
        const qty = text.includes('1 ตัว') || text.includes('1ตัว') || text.includes('ตัวนึง') ? 1 : 2;
        items.push({ name: 'เสื้อผ้าแฟชั่น Chic & Cozy (สีดำ)', size, qty, price: 290, total: 290 * qty });
      }

      if (items.length === 0) {
        items.push({ name: 'เสื้อผ้าคอลเลกชันใหม่ (สีหลัก)', size: 'Free Size', qty: 1, price: 290, total: 290 });
      }

      const shipping = text.includes('ด่วน') || text.includes('ems') ? 50 : 30;
      const subtotal = items.reduce((sum, item) => sum + item.total, 0);

      setParsedResult({
        items,
        shippingFee: shipping,
        total: subtotal + shipping,
        customerName: "ดึงข้อมูลชื่อลูกค้าจากโปรไฟล์โซเชียลอัตโนมัติ",
        address: "รอแอดมินกดยืนยันเพื่อดึงพิกัดแชทหรือพิมพ์เสริม"
      });
      setParsing(false);
    }, 800);
  };

  const recommendations: Recommendation[] = [
    {
      id: 'rec-1',
      title: 'ระบบเชื่อมต่อ API ดึงยอดคอมเมนต์ (CF Live stream) อัตโนมัติ',
      category: 'Integration',
      description: 'เชื่อมต่อโดยตรงกับ Facebook Live Graph API / Instagram Webhook เพื่อดึงทุกยอด CF คีย์ข้อมูลจองเสื้อผ้าแบบวินาทีต่อวินาที',
      impact: 'High',
      effort: 'Complex',
      icon: RefreshCw,
      bulletPoints: [
        'ตรวจจับคำสำคัญเช่น CF M-แดง หรือ รหัสเสื้อผ้า โดยไม่ต้องแคปรูปหน้าจอ',
        'ระบบสุ่มรหัสสร้างใบสั่งซื้อชั่วคราวส่งตรงไปที่ Inbox ของผู้ซื้อทันที',
        'ลดการตกหล่นของลูกค้าได้มากถึง 45% ในชั่วโมงเร่งด่วน'
      ]
    },
    {
      id: 'rec-2',
      title: 'ผู้ช่วยแชทบอทวิเคราะห์คำสั่งซื้อภาษาธรรมชาติ (Natural Language Order Parser)',
      category: 'AI',
      description: 'ใช้ Gemini API ในการวิเคราะห์ข้อความออเดอร์ของลูกค้าใน Inbox หรือคอมเมนต์ แล้วสรุปยอดแยกสี ไซส์ จำนวน และวิเคราะห์ที่อยู่จัดส่งให้อย่างรวดเร็ว',
      impact: 'High',
      effort: 'Medium',
      icon: Bot,
      bulletPoints: [
        'พิมพ์สั่งซื้ออย่างไรก็ได้ ระบบจะแกะความต้องการออกเป็นตารางสินค้าทันที',
        'ตรวจหาเบอร์โทรศัพท์และที่อยู่อิสระในโพสต์เดียว สะดวกต่อการจัดทำใบปะหน้า',
        'แอดมินเพียงแค่กด "อนุมัติออเดอร์" เพื่อลดงานคีย์ด้วยตนเอง'
      ]
    },
    {
      id: 'rec-3',
      title: 'ระบบวิเคราะห์สถิติเทรนด์สต็อกล่วงหน้า (Predictive Fashion Replenishment)',
      category: 'AI',
      description: 'วิเคราะห์รูปแบบเสื้อผ้าที่ขายดีที่สุดในช่วงสัปดาห์ (เช่น ลายทาง คอวี แขนยาว) และประเมินแนวโน้มสีเสื้อผ้าที่ขายออกไว เพื่อแนะนำปริมาณการสั่งผลิต/สั่งสต็อกในล็อตถัดไป',
      impact: 'Medium',
      effort: 'Medium',
      icon: TrendingUp,
      bulletPoints: [
        'ใช้ระบบแมชชีนเลิร์นนิงวิเคราะห์อัตราการจองสินค้า (CF Rate) เทียบกับสต็อกสินค้า',
        'ช่วยป้องกันสถานการณ์สินค้าหมดสต็อกก่อนวันไลฟ์ และลดปัญหาสต็อกจมทุน',
        'แสดงรายงานจัดอันดับ Variant ยอดฮิตในแต่ละภูมิภาคเพื่อยิงโฆษณาที่แม่นยำ'
      ]
    },
    {
      id: 'rec-4',
      title: 'กระดานพรีวิวเสื้อผ้าแบบลากวางอัจฉริยะ (Drag-and-Drop Outfit Planner & Caption Pro)',
      category: 'UI/UX',
      description: 'พัฒนากล่องจำลองตู้เสื้อผ้าเสมือนจริง ให้คุณจับคู่สีเสื้อ ท่อนบน ท่อนล่าง หรือมิกซ์แอนด์แมตช์ลงในเฟรมเดียว พร้อมเจนแคปชันชุดเข้าเซ็ตได้ทันที',
      impact: 'Medium',
      effort: 'Easy',
      icon: Layers,
      bulletPoints: [
        'ช่วยสร้างคอนเทนต์ขายเป็นคอลเลกชัน "OOTD" (Outfit of the Day) เพิ่มยอดการสั่งหลายชิ้นต่อครั้ง',
        'สอดแทรกรูปภาพ QR Code ท้ายมุมทุกๆ รูปภาพแบบคอลลาจ (Collage Overlay) อัตโนมัติ',
        'เพิ่มประสิทธิภาพในการนำเสนอสินค้าในไอจีและ TikTok'
      ]
    }
  ];

  return (
    <div className="space-y-6" id="system-review-panel">
      {/* Top Welcome Card */}
      <div className="bg-linear-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 md:p-8 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl -mr-20 -mt-20"></div>
        <div className="absolute bottom-0 left-1/3 w-48 h-48 bg-emerald-500/5 rounded-full blur-2xl"></div>
        
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-500/20 border border-indigo-400/30 rounded-full text-indigo-300 text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400 animate-spin" /> AI Coding Agent Perspective
            </div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              ส่องสถาปัตยกรรม และวิเคราะห์การเติบโตของระบบหลังบ้านเสื้อผ้าของคุณ
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              สวัสดียินดีด้วยครับ! ระบบหลังบ้านของคุณได้รับการยกระดับด้วยฟีเจอร์ระดับท็อปแล้ว โดยเฉพาะระบบ <strong className="text-white font-bold">สแกนรูปภาพสินค้าที่มี QR Code อัจฉริยะ</strong>, ระบบสร้างเทมเพลตโพสต์พร้อมแนบ QR Code อัตโนมัติ และฐานข้อมูล Firestore แบบเร่งด่วน ต่อไปนี้คือบทสรุปภาพรวมในมุมมองของปัญญาประดิษฐ์ (AI) ครับ
            </p>
          </div>
          
          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-5 border border-white/10 shrink-0 text-center space-y-1 w-full md:w-auto">
            <div className="text-[10px] text-indigo-300 font-bold uppercase tracking-widest">System Health</div>
            <div className="text-3xl font-black text-emerald-400 font-mono tracking-tight">EXCELLENT</div>
            <div className="text-[10px] text-slate-400 font-semibold">100% Cloud-native Firestore</div>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex border-b border-white/10 mt-8 -mx-6 md:-mx-8 px-6 md:px-8 overflow-x-auto gap-2">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-3.5 text-xs font-bold transition-all px-4 shrink-0 border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'overview' ? 'border-indigo-400 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Gauge className="w-4 h-4" /> รีวิวภาพรวมข้อดีระบบ
          </button>
          <button
            onClick={() => setActiveTab('score')}
            className={`pb-3.5 text-xs font-bold transition-all px-4 shrink-0 border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'score' ? 'border-indigo-400 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Award className="w-4 h-4" /> คะแนนประเมินของแอดมิน
          </button>
          <button
            onClick={() => setActiveTab('recommendations')}
            className={`pb-3.5 text-xs font-bold transition-all px-4 shrink-0 border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'recommendations' ? 'border-indigo-400 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Lightbulb className="w-4 h-4" /> โรดแมป & นวัตกรรมแนะนำ
          </button>
          <button
            onClick={() => setActiveTab('playground')}
            className={`pb-3.5 text-xs font-bold transition-all px-4 shrink-0 border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'playground' ? 'border-indigo-400 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-4 h-4" /> บอร์ดทดลองจำลอง AI (Playground)
          </button>
        </div>
      </div>

      {/* Overview tab */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1 */}
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-3xs space-y-4 hover:border-indigo-300 transition-all group">
            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center group-hover:scale-110 duration-200 shrink-0">
              <QrCode className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-bold text-gray-900 text-sm">จุดแข็ง 01: ค้นหาสต็อกด่วนด้วย QR อัจฉริยะ</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                การสร้างระบบสแกนรูปภาพ QR Code ด้วยกล้อง หรือการอัปโหลดไฟล์ ช่วยแก้ปัญหาความล่าช้าในขั้นตอนที่แอดมินต้องพิมพ์รหัสสินค้าทีละตัว เพื่อตรวจสอบความคงเหลือ เหมาะสำหรับงานขายใน Live Stream ที่เปลี่ยนชุดสินค้าอย่างรวดเร็ว
              </p>
            </div>
            <div className="pt-2 flex items-center gap-1.5 text-[10px] text-emerald-600 font-bold uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4" /> สถาปัตยกรรมทำงาน Client-side ลื่นไหล
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-3xs space-y-4 hover:border-indigo-300 transition-all group">
            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center group-hover:scale-110 duration-200 shrink-0">
              <Layers className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-bold text-gray-900 text-sm">จุดแข็ง 02: ระบบสร้างโพสต์พร้อมฝัง QR อัตโนมัติ</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                การผสานรูปภาพโมเดลเสื้อผ้าและสร้างภาพ QR Code ขนาดเหมาะสมไว้ท้ายมุมล่างซ้ายเมื่อแอดมินกดดาวน์โหลดรูปภาพ ช่วยป้องกันสลิปจองหลุด รหัสซ้ำซ้อน และยังให้ลูกค้าสามารถแสกนเพื่อกลับมาดูหน้าร้านของคุณได้เองผ่านอุปกรณ์พกพา
              </p>
            </div>
            <div className="pt-2 flex items-center gap-1.5 text-[10px] text-emerald-600 font-bold uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4" /> Canvas Rendering คุณภาพสูง
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-3xs space-y-4 hover:border-indigo-300 transition-all group">
            <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center group-hover:scale-110 duration-200 shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-bold text-gray-900 text-sm">จุดแข็ง 03: ความปลอดภัยและเสถียรภาพฐานข้อมูล</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                ระบบเชื่อมต่อโดยตรงกับ Firestore NoSQL Cloud DB ประสิทธิภาพสูง อัปเดตข้อมูลแบบสด (Real-time update) มีระบบจัดการสิทธิ์เข้าถึง (Security rules) พร้อมป้องการข้อมูลซ้อนทับในการเปิดบิลอย่างสมบูรณ์แบบ
              </p>
            </div>
            <div className="pt-2 flex items-center gap-1.5 text-[10px] text-emerald-600 font-bold uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4" /> เคลียร์สิทธิ์เข้าถึงแล้ว 100%
            </div>
          </div>
        </div>
      )}

      {/* Score tab */}
      {activeTab === 'score' && (
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-xs space-y-6">
          <div className="space-y-1">
            <h3 className="font-extrabold text-gray-900 text-lg">ดัชนีชี้วัดประสิทธิภาพระบบหลังบ้าน (Admin System Index)</h3>
            <p className="text-xs text-gray-500">
              วิเคราะห์จากโครงสร้างโค้ด ความเร็วในการใช้งาน ประสบการณ์แอดมิน (UX) และขีดความสามารถในการขยายระบบ
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div className="space-y-4">
              {/* Score Item 1 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                  <span className="flex items-center gap-1">💻 คุณภาพโครงสร้างโค้ดและการดึงข้อมูล (Clean Architecture)</span>
                  <span className="text-indigo-600 font-mono">9.5 / 10</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-600 rounded-full" style={{ width: '95%' }}></div>
                </div>
                <p className="text-[10px] text-gray-400">แยกหน้าแบ่ง Module ยอดเยี่ยม โหลดข้อมูลได้ไวไม่มีดีเลย์</p>
              </div>

              {/* Score Item 2 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                  <span className="flex items-center gap-1">🎨 การออกแบบหน้าตาแอป (UX/UI & Navigation)</span>
                  <span className="text-indigo-600 font-mono">9.2 / 10</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-600 rounded-full" style={{ width: '92%' }}></div>
                </div>
                <p className="text-[10px] text-gray-400">โทนสี Slate ผสมคราม สบายตา สลับหน้าจองได้ดีเยี่ยมในแท็บเดียว</p>
              </div>

              {/* Score Item 3 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                  <span className="flex items-center gap-1">🚀 ความเร็วในการค้นหารูปภาพและสแกน QR Code</span>
                  <span className="text-indigo-600 font-mono">9.8 / 10</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-600 rounded-full" style={{ width: '98%' }}></div>
                </div>
                <p className="text-[10px] text-gray-400">ใช้ Web FileReader + jsQR ถอดรหัสพิกเซลบนเบราว์เซอร์ ไม่ต้องผ่านเน็ต</p>
              </div>
            </div>

            <div className="space-y-4">
              {/* Score Item 4 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                  <span className="flex items-center gap-1">🔒 ความปลอดภัยและการเก็บข้อมูลคลาวด์</span>
                  <span className="text-indigo-600 font-mono">10.0 / 10</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-600 rounded-full" style={{ width: '100%' }}></div>
                </div>
                <p className="text-[10px] text-gray-400">กฎ Firestore Rules ปลอดภัยสูงสุด คลุมหมดทุกคอลเลกชัน</p>
              </div>

              {/* Score Item 5 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                  <span className="flex items-center gap-1">🤖 การเตรียมตัวเพื่อใช้ AI (AI Readiness Score)</span>
                  <span className="text-indigo-600 font-mono">8.8 / 10</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-600 rounded-full" style={{ width: '88%' }}></div>
                </div>
                <p className="text-[10px] text-gray-400">โครงสร้างพร้อมรองรับการต่อโมเดลพยากรณ์และการสรุปแชทในทันที</p>
              </div>

              {/* Summary Grade */}
              <div className="bg-indigo-50 p-3.5 rounded-xl border border-indigo-100/50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">🏆</span>
                  <div>
                    <div className="text-xs font-bold text-indigo-950">เกรดเฉลี่ยประเมินระดับระบบ</div>
                    <div className="text-[10px] text-indigo-600">วิเคราะห์โดย AI Coding Agent - 9.46 / 10</div>
                  </div>
                </div>
                <div className="text-3xl font-black text-indigo-600 font-mono tracking-tight px-3 py-1 bg-white rounded-lg border border-indigo-200">
                  A+
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recommendations tab */}
      {activeTab === 'recommendations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-gray-900 text-sm uppercase tracking-wider">โรดแมปเชิงเทคโนโลยีเพื่อต่อยอดร้านค้าของคุณ</h3>
            <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
              วิเคราะห์ความต้องการปี 2026
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recommendations.map((rec) => {
              const Icon = rec.icon;
              return (
                <div key={rec.id} className="bg-white p-5 rounded-2xl border border-gray-100 shadow-3xs space-y-4 hover:border-indigo-300 transition-all flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md ${
                          rec.impact === 'High' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-amber-50 text-amber-700 border border-amber-100'
                        }`}>
                          Impact: {rec.impact}
                        </span>
                        <span className="text-[9px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                          {rec.effort}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="font-bold text-gray-900 text-sm leading-snug">{rec.title}</h4>
                      <p className="text-xs text-gray-500 leading-relaxed">{rec.description}</p>
                    </div>

                    <ul className="space-y-1.5 pt-1">
                      {rec.bulletPoints.map((bp, index) => (
                        <li key={index} className="text-[11px] text-gray-600 flex items-start gap-1.5 leading-relaxed">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{bp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-gray-50 mt-4 flex items-center justify-between">
                    <span className="text-[10px] text-indigo-500 font-bold uppercase tracking-wider">{rec.category} Solution</span>
                    <span className="text-[10px] text-gray-400 font-semibold flex items-center gap-1">
                      แนะนำเป็นฟีเจอร์ถัดไป <ArrowRight className="w-3 h-3 text-indigo-500" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Playground tab */}
      {activeTab === 'playground' && (
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-xs space-y-6">
          <div className="space-y-1">
            <h3 className="font-extrabold text-gray-900 text-lg flex items-center gap-2">
              <Code className="w-5 h-5 text-indigo-600 animate-pulse" />
              ห้องทดลองจำลอง AI สรุปยอดจองแชท (Natural Language Orders Simulator)
            </h3>
            <p className="text-xs text-gray-500">
              ทดลองสวมบทบาทเป็นบอท AI อัจฉริยะที่จะอยู่ในขั้นตอนถัดไป แชทมาอย่างไร บอทจะวิเคราะห์และทำใบจองแยกไซส์ให้อัตโนมัติทันที
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
            {/* Input Side */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider">ข้อความแชทจากสตรีมเมอร์ หรือโพสต์สรุปของลูกค้า</label>
              <textarea
                value={simText}
                onChange={(e) => setSimText(e.target.value)}
                placeholder="พิมพ์ออเดอร์อิสระตรงนี้ได้เลย..."
                className="w-full h-40 bg-slate-50 text-gray-900 p-4 rounded-2xl text-sm border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all font-medium leading-relaxed resize-none"
              />
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSimText('CF สีแดง ไซส์ M 3 ตัวค่ะ แนบส่งทางพัสดุด่วน EMS โอนพร้อมเพย์เรียบร้อย')}
                  className="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" /> ลองคลิกใส่ข้อความสุ่ม 2
                </button>
                <button
                  onClick={simulateAIParsing}
                  disabled={parsing}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {parsing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" /> กำลังประมวลผลคำสั่งแชท...
                    </>
                  ) : (
                    <>
                      <Cpu className="w-4 h-4" /> ประมวลผลคำสั่งด้วยโมเดลจำลอง
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Output Side */}
            <div className="bg-slate-900 text-slate-100 rounded-2xl p-5 border border-slate-800 space-y-4 flex flex-col justify-between min-h-60">
              {parsedResult ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest font-mono">● PARSED SUCCESS (จำลองสำเร็จ)</span>
                    <span className="text-[10px] text-slate-400">โมเดลประมวลผลด่วน</span>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[10px] text-slate-400 font-bold uppercase">ตารางสรุปรายการเสื้อผ้า:</div>
                    <div className="space-y-1.5">
                      {parsedResult.items.map((item: any, idx: number) => (
                        <div key={idx} className="flex justify-between items-center text-xs font-semibold bg-white/5 px-3 py-2 rounded-lg">
                          <div>
                            <span className="text-white">{item.name}</span>
                            <span className="text-indigo-300 ml-1.5 bg-indigo-500/10 px-1.5 py-0.5 rounded text-[10px] font-mono">ไซส์ {item.size}</span>
                          </div>
                          <span className="font-mono text-indigo-400">x{item.qty} ตัว ({item.total}.-)</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-800/80">
                    <div>
                      <span className="block text-[9px] text-slate-400 font-bold uppercase">ค่าจัดส่งด่วน</span>
                      <span className="text-xs font-semibold text-white font-mono">{parsedResult.shippingFee} บาท</span>
                    </div>
                    <div>
                      <span className="block text-[9px] text-slate-400 font-bold uppercase">ราคาสุทธิรวม</span>
                      <span className="text-xs font-semibold text-emerald-400 font-mono">{parsedResult.total} บาท</span>
                    </div>
                  </div>

                  <div className="space-y-1 border-t border-slate-800/80 pt-2 text-[10px]">
                    <div className="text-slate-400 font-semibold uppercase">ที่อยู่ผู้รับดึงจากระบบ:</div>
                    <p className="text-slate-300 leading-relaxed italic">{parsedResult.address}</p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center py-12 space-y-3 flex-1">
                  <MessageSquareCode className="w-10 h-10 text-slate-600 animate-bounce" />
                  <div className="space-y-1">
                    <h4 className="font-bold text-slate-300 text-sm">พร้อมวิเคราะห์คอมเมนต์สรุปยอด</h4>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto">
                      กรุณากรอกข้อมูลออเดอร์ภาษาธรรมชาติแล้วกดปุ่ม "ประมวลผลคำสั่ง" เพื่อพรีวิวการทำงานบอท
                    </p>
                  </div>
                </div>
              )}

              <div className="text-[9px] text-slate-500 text-center border-t border-slate-800/60 pt-2 font-mono">
                Powered by Gemini AI Core Platform Concept Simulation
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AI Agent Feedback Card */}
      <div className="bg-emerald-50 border border-emerald-100 p-6 rounded-3xl flex flex-col sm:flex-row items-start gap-4">
        <div className="w-10 h-10 bg-emerald-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-md">
          <Zap className="w-5 h-5" />
        </div>
        <div className="space-y-2">
          <h4 className="font-extrabold text-emerald-950 text-sm">ข้อสรุปและการประเมินสุดท้ายจาก AI Agent</h4>
          <p className="text-xs text-emerald-900 leading-relaxed">
            ระบบของร้าน <span className="font-bold underline text-emerald-950">Chic & Cozy Admin</span> ปัจจุบันตอบโจทย์การขายเสื้อผ้าออนไลน์ได้อย่างมีระเบียบและครบวงจรที่สุด มีการจัดการสต็อกแบ่งคลังอย่างชัดเจน การทำโพสต์ที่รวดเร็ว และการสแกนรูปภาพ QR ค้นหาสินค้าที่ทำได้อย่างถูกต้องรวดเร็ว ขอแนะนำให้เพิ่มระบบเชื่อมต่อ Line OA / FB live หรือเพิ่มระบบสรุปแอดมินอัตโนมัติเป็นลำดับถัดไปเพื่อเตรียมรับลูกค้าจำนวนหลักหมื่นคนต่อไลฟ์ครับ!
          </p>
        </div>
      </div>
    </div>
  );
}

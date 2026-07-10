import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Shared Gemini API client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware
  app.use(express.json({ limit: '10mb' }));

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // API: Generate Clothing Selling Caption using Gemini
  app.post("/api/generate-caption", async (req, res) => {
    try {
      const { name, category, price, description, style = "น่ารักสดใส" } = req.body;

      if (!name) {
        return res.status(400).json({ error: "กรุณาระบุชื่อสินค้า" });
      }

      const prompt = `คุณคือสุดยอดนักเขียนคำบรรยายสินค้า (Copywriter) สำหรับร้านเสื้อผ้าแฟชั่นในประเทศไทยที่ขายผ่าน Facebook Page และ Instagram โพสต์ของคุณต้องดูน่าสนใจ ดึงดูดสายตา มีการจัดระเบียบข้อมูลให้อ่านง่าย กระตุ้นความยากได้ของลูกค้า มีการใช้ Emojis ที่เหมาะสม และระบุรายละเอียดสินค้าอย่างครบถ้วน

ข้อมูลสินค้า:
- ชื่อสินค้า: ${name}
- หมวดหมู่: ${category || "เสื้อผ้าแฟชั่น"}
- ราคาขาย: ${price ? price + " บาท" : "ระบุในแชท"}
- รายละเอียด/วัสดุ: ${description || "เนื้อผ้าใส่สบาย ทรงสวย แมทช์ง่าย"}
- โทนเสียง/สไตล์โพสต์ที่ต้องการ: ${style} (เช่น น่ารักสดใส, สวยหรูดูแพง, มินิมอลเรียบเก๋, เท่ๆ สตรีท)

กรุณาเขียนคำบรรยายโพสต์ขายสินค้าตัวนี้ให้ออกมาเป็นภาษาไทย โดยแบ่งเนื้อหาเป็นส่วนๆ ดังนี้:
1. หัวข้อหรือแคปชั่นเปิดตัวปังๆ (ดึงดูดความสนใจทันที)
2. คำโปรยอธิบายจุดเด่นความสวยงามและสไตล์ของเสื้อผ้าตัวนี้
3. รายละเอียดสินค้าแบบอ่านง่าย (เช่น รหัสสินค้า, ราคา, ขนาดที่พร้อมส่ง, การดูแลรักษา)
4. โปรโมชั่นหรือข้อเสนอพิเศษสั้นๆ กระตุ้นให้รีบโอน (เช่น "พร้อมส่งมีจำนวนจำกัด!", "ชำระเงินวันนี้ส่งฟรี!")
5. ช่องทางการสั่งซื้อ (เช่น "ทักแชทเพจส่งรูปสินค้าได้เลยค่ะ")
6. แฮชแท็กที่เกี่ยวข้องยอดนิยมสำหรับการขายเสื้อผ้าแฟชั่นออนไลน์ (รวม 5-10 แท็ก)

เขียนให้ออกมาเป็นข้อความที่พร้อมนำไปก็อปปี้โพสต์ขายได้ทันที ไม่ต้องมีข้อความเกริ่นนำอื่นใดนอกจากตัวโพสต์จริงเท่านั้น`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          temperature: 0.8,
        }
      });

      const caption = response.text || "ขออภัย ไม่สามารถสร้างคำบรรยายสินค้าได้ในขณะนี้";
      res.json({ caption });
    } catch (error: any) {
      console.error("Gemini API Error:", error);
      res.status(500).json({ 
        error: "เกิดข้อผิดพลาดในการเรียกใช้งานระบบ AI", 
        details: error?.message || String(error)
      });
    }
  });

  // Vite middleware for development or static serving for production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();

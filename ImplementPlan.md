

# แผนงานโครงการและข้อกำหนดทางเทคโนโลยีฉบับสมบูรณ์ (Comprehensive Project Plan & Tech Stack Specification)

ผมขออธิบายภาพรวมก่อนนะ ว่าอยากให้เว็ปนี้ทำไรได้บ้าง คือ หลักๆคือจะให้เป๋นเว็ปสื่อสาร2ทาง ของผู้พิการ เเละคนธรรมดา โดยวิธ๊ใช้คือ จะให้คนธรรมดา หันจอโทรศีัพเข้าหาผู้ป่วย เมื่อผู้ป่วยทำท่า  เว็ปเราจะเเปลภาษามือให้ เเละจะให้มีเสียงอ่านให้เราได้ยิน จากนั้นเราจะเปิดไมค์ตอบได้ทันที โดยที่เสียงเราจะถูกอัดเเละตคอบกลับไปให้ผู้พิการเห็น โดยจะขึ้นเป็นการตอบกลับ ให้เเห็นเหมือนประวัติเเชท เหมือนคุย massage เเละผมยังคิดไรเเปลกๆได้อีกด้วย เช่น การทำระบบที่ทำให้ผู้พิการ ใช้นิ้วมือวาดบนจอได้5555 เเต่ก็ทำอื่นๆได้ด้วย เช่น อาจเป็นเเหล่งเรียนรู่หรือ community ของผู้พิการทางการได้ยินไปในตัว ซึ่งตอนนี้ก็ยังขาดหลายๆระบบอยู่ เเละเราพยายามอย่างมากที่จะทำให้ tech หรือการใช้งาน ลูกเล่นไรต่างๆ ให้มันพิเศษ​หรือลิ้ำกว่าคนอื่น ถ้าคุณคิดออกเพิ่มเติมก็บอกได้เลย
**ชื่อโปรเจกต์:** แพลตฟอร์มสื่อสาร 2 ทางและคอมมูนิตี้สำหรับผู้พิการทางการได้ยิน (TSL-First Web Application)  
**เอกสารเวอร์ชัน:** 2.0 (ครอบคลุมวิสัยทัศน์ ภาพรวมระบบ แผนการดำเนินงาน และ สเปก Tech Stack ใหม่ทั้งหมด)

---

## 1. ภาพรวมโปรเจกต์ (Project Vision & Core Purpose)

โปรเจกต์นี้คือการพัฒนา **Web Application สื่อสาร 2 ทางแบบ Real-time** เพื่อทลายกำแพงการสื่อสารระหว่าง **"ผู้พิการทางการได้ยิน (ผู้ใช้ภาษามือไทย - TSL)"** และ **"คนธรรมดา"** โดยใช้เทคโนโลยี AI และ Computer Vision ล้ำยุค มาช่วยแปลภาษามือ ถ่ายทอดอารมณ์และตัวตนของผู้ป่วยออกมาเป็นเสียงพูดมนุษย์อย่างเป็นธรรมชาติ พร้อมระบบตอบกลับที่เข้าใจง่ายผ่านข้อความแชตและ 3D Avatar

### จุดเด่นและความพิเศษของระบบ (Unique Selling Points):
1. **Context-Aware Speech:** เสียงพูดที่แปลจากภาษามือไม่ได้เป็นเสียงหุ่นยนต์ทื่อๆ แต่ปรับเปลี่ยนตาม **เพศ, ช่วงอายุ, และสีหน้าอารมณ์** ของผู้ป่วยในขณะนั้นจริง
2. **Interactive 3D Avatar Response:** เมื่อคนธรรมดาพูดตอบกลับ เสียงจะถูกเปลี่ยนเป็นข้อความแชต และแสดงผลผ่านตัวละคร **3D Avatar (Ready Player Me)** ที่แสดงท่าทางภาษามือไทยตอบกลับ
3. **Touchless Air-Drawing Canvas:** เพิ่มทางเลือกการสื่อสารสำหรับผู้ป่วยที่ไม่สะดวกทำภาษามือ ให้สามารถ **วาดรูปหรือเขียนตัวหนังสือกลางอากาศ** โดยใช้ปลายนิ้วขยับผ่านกล้อง
4. **TSL First-Mover & Community Ecosystem:** เป็นศูนย์กลางเรียนรู้ภาษามือไทย และเปิดระบบ Crowdsourcing ให้สังคมผู้พิการทางการได้ยินร่วมกันสร้าง Dataset ภาษามือไทยที่ใหญ่ที่สุด

---

## 2. ขั้นตอนและรูปแบบการใช้งาน (User Flow & Modes)

### 2.1 โหมดสื่อสารหลัก (Real-time 2-Way Conversation Mode)
```
[ คนธรรมดาหันกล้องเข้าหาผู้ป่วย ]
               │
               ▼
   [ ผู้ป่วยทำภาษามือ TSL + แสดงสีหน้า ]
               │
               ├─► (MediaPipe) ──► แปลภาษามือเป็นข้อความ
               └─► (Face-API.js) ──► ตรวจจับ เพศ / อายุ / สีหน้าอารมณ์
               │
               ▼
[ เสียงสังเคราะห์ ElevenLabs ออกลำโพง ] ──► (ปรับโทนเสียงตาม เพศ+อายุ+อารมณ์)
               │
               ▼
   [ คนธรรมดาเปิดไมค์พูดตอบกลับ ]
               │
               ▼
   [ ระบบแปลงเสียงพูดเป็นข้อความ (STT) ]
               │
               ▼
[ หน้าจอแสดงผล Message Stream แชต + 3D Avatar ทำภาษามือ TSL ตอบกลับ ]
```

### 2.2 โหมดวาดนิ้วกลางอากาศ (Air-Drawing Canvas Mode)
1. ผู้ป่วยยกนิ้วชี้ขึ้นมาส่องที่กล้อง ระบบจะแสดง Cursor วงกลมลอยตามปลายนิ้วแบบ Real-time
2. ผู้ป่วยแตะนิ้วชี้กับนิ้วโป้งเข้าหากัน (Pinch) หรือกดน้ำหนัก เพื่อเริ่มลากเส้นวาดภาพ/เขียนข้อความบนหน้าจอ
3. ภาพวาดจะเด้งไปแสดงบนหน้าจอสนทนาทันที ช่วยในการสื่อสารเรื่องตำแหน่งที่เจ็บหรือรูปทรงสิ่งของ

### 2.3 โหมดคอมมูนิตี้และคลังความรู้ (TSL Community & Dictionary)
1. **Interactive TSL Dictionary:** คลังคำศัพท์ภาษามือไทยพร้อมวิดีโอตัวอย่าง และระบบ AI ตรวจจับกล้องให้คนทั่วไปเข้ามาฝึกทำตามแบบ Gamification
2. **Crowdsourcing TSL Data:** หน้าเปิดรับการบริจาคท่าทางภาษามือ โดยผู้ใช้สามารถอัดวิดีโอทำท่าทางตามคำศัพท์เพื่อนำไปใช้ฝึกฝนโมเดล AI ในอนาคต

---

## 3. สเปกเทคโนโลยีระบบใหม่ (Updated Tech Stack Specification)

*หมายเหตุ: ส่วนนี้เน้นเฉพาะโมดูลและเทคโนโลยีระบบใหม่ที่นำเข้ามาเสริมประสิทธิภาพระบบเดิม*

### 3.1 Context-Aware Speech & Demographic Engine
* **Face & Demographic Analysis:** `@vladmandic/face-api` (รันบน WebGL / TensorFlow.js ฝั่ง Client-side)
  * *ฟังก์ชัน:* ตรวจจับจุดใบหน้า, จำแนกเพศ (Male/Female), ประเมินช่วงอายุ (Age), และตรวจจับอารมณ์ 7 สภาวะ (Neutral, Happy, Sad, Angry, Fearful, Disgusted, Surprised)
* **Voice Generation (Primary Engine):** `ElevenLabs API` (Multilingual v3 Model)
  * *ฟังก์ชัน:* แปลงข้อความ TSL เป็นเสียงพูดมนุษย์ความละเอียดสูง ปรับเปลี่ยนค่า Stability, Similarity Boost, และ Style Exaggeration ตามอารมณ์จริง
* **Voice Generation (Fallback/High Volume):** `Azure Neural TTS API`
  * *ฟังก์ชัน:* รองรับการปรับแต่ง SSML (Speech Synthesis Markup Language) สำหรับกรณีต้องการประหยัดโควต้า

#### โครงสร้างการแมปข้อมูลอารมณ์และโปรไฟล์เสียง (JSON Data Payload)
```json
{
  "translated_text": "รู้สึกเจ็บที่ท้องตรงนี้ครับ",
  "demographics": {
    "gender": "male",
    "age_range": "20-30",
    "detected_age": 25.4
  },
  "emotional_state": {
    "primary": "pained_sad",
    "confidence": 0.89,
    "secondary": "fearful"
  },
  "elevenlabs_config": {
    "voice_id": "male_young_expressive_01",
    "settings": {
      "stability": 0.35,
      "similarity_boost": 0.85,
      "style": 0.40,
      "use_speaker_boost": true
    }
  }
}
```

### 3.2 3D Avatar Response Engine
* **Avatar Model Generator:** `Ready Player Me`
  * *รูปแบบไฟล์:* `.glb` / `.gltf` (Humanoid Skeleton Rigged Avatar) รองรับการสร้าง Avatar เลียนแบบผู้ใช้
* **3D Web Renderer:** `Three.js` หรือ `@react-three/fiber` (สำหรับ React/Next.js)
  * *ฟังก์ชัน:* โหลดโมเดล 3D, จัดแสงเงา, ควบคุม Bone Transformation และ AnimationMixer บนเว็บ
* **Motion Capture & TSL Animation Processing:**
  * **Option A (Offline Dataset Processing):** ใช้ `Plask.ai` / `DeepMotion` สกัด Motion Data (FBX/GLB) จากวิดีโอคนทำภาษามือจริง
  * **Option B (Real-time Keypoint Binding):** ใช้ `MediaPipe Holistic` ดึงพิกัดมือ/แขน ($X, Y, Z$) มา Map เข้ากับกระดูกของ Ready Player Me โดยตรง

### 3.3 Air-Drawing Canvas Engine
* **Hand Tracking AI:** `MediaPipe Hands` (Google)
  * *พิกัดสำคัญ:* Landmark 8 (`INDEX_FINGER_TIP`) สำหรับการลากเส้น และ Landmark 4 (`THUMB_TIP`) สำหรับ Gesture ตรวจจับการแตะนิ้ว
* **Canvas Renderer:** `HTML5 Canvas API` ร่วมกับ `Konva.js` หรือ `Fabric.js`
* **Noise Reduction & Smoothing:** ใช้ `1-Euro Filter` อัลกอริทึมช่วยคำนวณปรับเส้นวาดให้เรียบเนียน ลดอาการสั่นจากมือผู้ป่วย

---

## 4. แผนการพัฒนาโครงการอย่างละเอียด (Detailed Roadmap & Plan)

---

### 📍 Phase 1: MVP & Core Pipeline (เดือนที่ 1 – 2)
> **เป้าหมาย:** สร้างระบบสื่อสาร 2 ทางพื้นฐานที่ใช้งานได้จริงในชีวิตประจำวัน

* [ ] **สัปดาห์ที่ 1–2 (UI/UX & Architecture Design):**
  * ออกแบบ UI หน้าแชตให้รองรับ Accessibility (ปุ่มใหญ่ สีคมชัด กรอบวางตำแหน่งกล้อง)
  * วางโครงสร้างการเชื่อมต่อระหว่าง Video Stream, AI Worker Threads และ State Management
* [ ] **สัปดาห์ที่ 3–5 (TSL Model & Core Voice):**
  * รวบรวม Dataset ภาษามือไทย (TSL) หมวดชีวิตประจำวันและโรงพยาบาล (20–30 คำ)
  * เทรนโมเดลจำแนกท่าทางด้วย MediaPipe + Lightweight Classifier
  * เชื่อมต่อ **ElevenLabs API** สร้างเสียงพูดมาตรฐานภาษาไทย
* [ ] **สัปดาห์ที่ 6–8 (STT & 2-Way Flow Integration):**
  * ทำระบบกดไมค์พูดตอบกลับฝั่งคนธรรมดา เปลี่ยนเสียงเป็นข้อความแชต (Web Speech STT)
  * ทดสอบ Flow การสื่อสาร 2 ทางแบบครบวงจร (End-to-End Testing)

---

### 📍 Phase 2: Hyper-Personalization & 3D Avatar (เดือนที่ 3 – 4)
> **เป้าหมาย:** ยกระดับความล้ำ ปรับเสียงตามเพศ/อายุ/สีหน้า และนำ 3D Avatar มาใช้แสดงภาษามือตอบกลับ

* [ ] **สัปดาห์ที่ 9–10 (Face & Emotion Engine Integration):**
  * ติดตั้ง `@vladmandic/face-api` ทำงานขนานกับ MediaPipe บน Web Workers
  * เขียน Logic Mapping สภาวะอารมณ์/เพศ/อายุ เข้ากับ Parameter ของ ElevenLabs
* [ ] **สัปดาห์ที่ 11–12 (Ready Player Me & Three.js Integration):**
  * ติดตั้งระบบดึงโมเดล Ready Player Me (.glb) มาแสดงผลบนหน้าจอแชตด้วย Three.js
  * ทำระบบเลือก/ปรับแต่ง Avatar สำหรับผู้ใช้งาน
* [ ] **สัปดาห์ที่ 13–16 (TSL Motion Capture for Avatar):**
  * อัดวิดีโอท่าทาง TSL คำตอบรับยอดฮิต นำไปเข้า **DeepMotion / Plask** เพื่อแปลงเป็น Animation
  * นำไฟล์ Animation สวมเข้ากับ Ready Player Me ให้ขยับแสดงภาษามือเมื่อมีข้อความตอบกลับ

---

### 📍 Phase 3: Air-Drawing & Community Hub (เดือนที่ 5 – 6)
> **เป้าหมาย:** เพิ่มฟีเจอร์วาดนิ้วกลางอากาศ และสร้างระบบคอมมูนิตี้สำหรับผู้พิการทางการได้ยิน

* [ ] **สัปดาห์ที่ 17–19 (Air-Drawing Engine Development):**
  * พัฒนาระบบจับปลายนิ้วชี้ (MediaPipe Hands) ร่วมกับ HTML5 Canvas API
  * ใส่การคำนวณ `1-Euro Filter` เพื่อให้เส้นวาดนิ่งและเรียบเนียน
  * ทำระบบ Gesture Control (แตะนิ้วเพื่อวาด / แบมือเพื่อลบหน้าจอ)
* [ ] **สัปดาห์ที่ 20–22 (TSL Interactive Dictionary & Gamification):**
  * สร้างหน้าคลังคำศัพท์ภาษามือไทย พร้อมวิดีโอสอนทำตาม
  * ทำระบบตรวจจับกล้องแบบ Gamification ตรวจสอบความถูกต้องเมื่อผู้ใช้ฝึกทำท่าทาง
* [ ] **สัปดาห์ที่ 23–24 (Crowdsourcing Platform):**
  * ทำระบบอัดวิดีโอบริจาคท่าทาง TSL ให้ผู้ใช้ส่งคลิปเข้ามาสะสมในระบบเพื่อขยาย Dataset

---

### 📍 Phase 4: Long-Term Ecosystem & Open Dataset (เดือนที่ 7 เป็นต้นไป)
> **เป้าหมาย:** ขยายผลเชิงสังคม และสร้างระบบนิเวศ TSL AI ที่ยั่งยืน

* [ ] **การเปิดตัว Open TSL Dataset:** เปิด API/Dataset ภาษามือไทยให้ใช้นักพัฒนาและนักวิจัยนำไปใช้ต่อยอด
* [ ] **การเชื่อมต่อกับสถาบันการแพทย์/องค์กรผู้พิการ:** นำ Web App ไปทดลองใช้งานจริงในโรงพยาบาล หรือศูนย์บริการคนพิการ
* [ ] **Continuous Learning Pipeline:** นำข้อมูล TSL ที่ได้จาก Crowdsourcing มาเทรนโมเดลเพิ่มเติมแบบอัตโนมัติ

---

## 5. แผนการบริหารงบประมาณและทรัพยากร (Budget & Resource Plan)

| โมดูล / เครื่องมือ | เทคโนโลยีที่ใช้ | รูปแบบค่าใช้จ่าย | แผนการควบคุมงบประมาณ |
| :--- | :--- | :--- | :--- |
| **Demographic & Face AI** | `Face-API.js` | Client-side (Free) | **0 บาท** (รันบนเครื่องผู้ใช้ผ่าน WebGL) |
| **Air-Drawing Engine** | `MediaPipe Hands` | Client-side (Free) | **0 บาท** (รันบน Client-side 100%) |
| **3D Avatar & Web Graphics** | `Ready Player Me` + `Three.js` | Open Source / Free | **0 บาท** |
| **Motion Capture (TSL)** | `DeepMotion` / `Plask.ai` | Starter Plan | **~300 - 650 บาท/เดือน** (ใช้เฉพาะช่วงสกัดไฟล์ Animation) |
| **Voice Synthesis Engine** | `ElevenLabs API` | Free Tier ➔ Starter Plan | **~180 - 800 บาท/เดือน** ($5 - $22/mo ตามปริมาณการใช้งาน) |
| **Fallback Voice Engine** | `Azure Neural TTS` | Free Tier (0.5M char/mo) | **0 บาท** (ใช้เป็นระบบสำรองเมื่อ ElevenLabs โควต้าเต็ม) |
| **Web Hosting & DB** | `Vercel` + `Firebase` | Free Tier | **0 บาท** (รองรับ Traffic ช่วง MVP ได้สบาย) |

---
*เอกสารนี้จัดทำขึ้นเพื่อเป็นแผนงานแม่บท (Master Plan) ในการพัฒนาเว็บไซต์สื่อสาร 2 ทางสำหรับผู้พิการทางการได้ยินฉบับสมบูรณ์*

# หมู่บ้านเป็ด (Duck Village) — รุ่นทดสอบ

แทนที่เกมอาณาจักรเกาะเมื่อ 28 ธ.ค. 2026 เกมเก่าทั้งหมดอยู่ในกิ่ง `archive/island-kingdom-2026-12-28`

ผู้เล่นเป็นนายกเป็ดหัวหม้อ สร้างหมู่บ้านจากของใช้ในบ้านคน: ปลูก → แปรรูป → ส่งออเดอร์ → ย่องไปขนของตอนแมวหลับ → เอามาสร้างอาคาร เล่นได้ทั้งไทยและอังกฤษ ไม่ต้องใช้เซิร์ฟเวอร์

- โค้ดเกม: `src/game.html` · รูป: `art/duck/sprites` · รวมเป็นไฟล์เดียวด้วย `python tools/build.py` → `app/src/main/assets/index.html` (ห้ามแก้ไฟล์นี้ตรง ๆ)
- ปั้นภาพใหม่: `pip install bpy==5.1.2 pillow` → `python art/duck/duckville.py [ชื่อภาพ]` → `python tools/pack_duck.py` → `python tools/build.py`
- อาคาร ราคา เวลา อยู่ในตัวแปร `B` · ภารกิจอยู่ใน `QUEST` · เรื่องป่วนอยู่ใน `TROUBLE` · เหตุผลที่ต้องยืมของแต่ละชิ้นอยู่ใน `STORY` และจดหมายจากเจ้าของบ้านอยู่ใน `NOTE` · เซฟอยู่ที่ `duckVillage1` ใน localStorage
- ยังไม่มีโฆษณาและระบบซื้อของ

## ระบบแพตช์

ทุกครั้งที่เปิดแอป แอปจะโหลด `app/src/main/assets/index.html` จาก branch `main` ถ้า `<meta name="game-version">` สูงกว่าตัวในเครื่อง
ปล่อยแพตช์: แก้ `src/game.html` → เพิ่มเลข `game-version` → รัน build → push เข้า `main`

ชื่อแอป ไอคอน และหน้าโหลดเปลี่ยนได้เฉพาะตอนติดตั้ง APK ใหม่ (GitHub Actions → DuckVillage-debug-apk)
ถ้าแพตช์ต้องใช้แอปรุ่นใหม่ ให้ตั้ง `<meta name="app-min">` เป็น versionCode ขั้นต่ำ · `signing/test-key.p12` เป็นกุญแจทดสอบเท่านั้น

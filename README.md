# อาณาจักรเกาะ (Island Kingdom) — เวอร์ชันใหม่

เริ่มสร้างใหม่ทั้งหมด (ธ.ค. 2026) แนวทาง Wild Water World ผสมเกมเรา: ลินตัดไม้ ทุบหิน ได้ของสุ่ม สร้างอาคารแบบประกอบทีละชิ้น ขยายเกาะ สู้สัตว์ร้ายและโจรสลัด เล่นออฟไลน์ ใช้ฐานข้อมูลในเครื่องกับบัญชี Google Play Games ไม่มีเซิร์ฟเวอร์

- ตัวเกมอยู่ไฟล์เดียว: `app/src/main/assets/index.html` สร้างจาก `src/game.html` + รูปใน `art/sprites` ด้วย `python tools/build.py` (ต้องมี Pillow) ห้ามแก้ index.html ตรง ๆ
- ภาพเกาะและภาพวัตถุใช้ของเดิมจาก Blender ผังชายหาด/ป่าด้านในคำนวณจาก `art/sprites/terrain.webp` อัตโนมัติ (`tools/terrain_mask.py`)
- โฆษณาตอนนี้เป็นแบบจำลอง 5 วินาที ถ้าแอปมี `window.IslandAds.show()` เกมจะใช้ตัวนั้น แล้วรอ `window.onAdReward()` หรือ `window.onAdFailed()`
- แอป Android เป็น WebView ห่อไฟล์นี้ไว้
- push เข้า `main` แล้ว GitHub Actions จะสร้าง APK ให้ดาวน์โหลดในแท็บ Actions → IslandKingdom-debug-apk
- รูปและโค้ดของเกมเวอร์ชันเก่าสำรองไว้ใน Google Drive และยังอยู่ในประวัติ Git (ก่อน commit ที่ลบโค้ดเก่า)

## ระบบแพตช์ (ไม่ต้อง build APK ใหม่)

ทุกครั้งที่เปิดแอป (และทุก 10 นาทีที่กลับเข้าเกม) แอปจะโหลด `app/src/main/assets/index.html` ล่าสุดจาก branch `main`
ถ้า `<meta name="game-version">` สูงกว่าตัวที่เครื่องมีอยู่ จะเก็บไว้และโหลดเกมใหม่ทันที เซฟของผู้เล่นยังอยู่ครบ

ปล่อยแพตช์: แก้ `index.html` → เพิ่มเลข `game-version` ขึ้น 1 → push เข้า main (Actions จะไม่ build APK สำหรับการแก้ไฟล์นี้)

ต้อง build APK ใหม่เฉพาะตอนแก้โค้ด Android (Java/Manifest/gradle) — ถ้าแพตช์ต้องใช้แอปรุ่นใหม่ ให้ตั้ง `<meta name="app-min">` เป็น versionCode ขั้นต่ำ

`signing/test-key.p12` เป็นกุญแจสำหรับทดสอบเท่านั้น (ให้ APK ทุกรุ่นติดตั้งทับกันได้) ตอนขึ้น Google Play ให้ใช้กุญแจ release แยกต่างหาก

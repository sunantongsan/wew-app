# หมู่บ้านเป็ด (Duck Village) — รุ่นทดสอบ

แทนที่เกมอาณาจักรเกาะเมื่อ 28 ธ.ค. 2026 เกมเก่าทั้งหมดอยู่ในกิ่ง `archive/island-kingdom-2026-12-28`

เกมสร้างเมืองแบบสบายๆ ผู้เล่นเป็นนายกเป็ดหัวหม้อ สร้างเมืองบนแปลงที่ดินริมถนนด้วยของใช้ในบ้านคน: บ้านเพิ่มประชากร → เก็บภาษี → ร้านค้าและตลาด → อาคารสาธารณะเพิ่มรายได้ → ขยายไปเกาะใหม่
ไฟฟ้า/ประปาต้องพอกับจำนวนเป็ด ไม่งั้นรายได้ลด · ผู้ช่วยผู้ใหญ่บ้านเก็บของให้เอง (ขั้น 2 ส่งออเดอร์ ขั้น 3 ซ่อม) · โรงงานผลิตของส่งออก · ท่าเรือส่งไปต่างประเทศ ครบ 3 เที่ยวเปิดประเทศถัดไป (`LANDS`)
มีภัยมาเป็นระลอก (นกนางนวล โจรแมว แมวยักษ์ คลื่นยักษ์) เตือนล่วงหน้าให้สร้างป้อม ถ้ากันไม่อยู่อาคารพังแต่ซ่อมได้เสมอ การไปยืมของใช้เฉพาะหลังแรกของอาคารพิเศษ

- โค้ดเกม: `src/game.html` · รูป: `art/duck/sprites` · รวมเป็นไฟล์เดียวด้วย `python tools/build.py` → `app/src/main/assets/index.html` (ห้ามแก้ไฟล์นี้ตรง ๆ)
- ปั้นภาพใหม่: `pip install bpy==5.1.2 pillow` → `python art/duck/duckville.py [ชื่อภาพ]` → `python tools/pack_duck.py` → `python tools/build.py`
- อาคาร ราคา จำนวนเป็ดที่ปลดล็อก อยู่ในตัวแปร `B` · ภัยอยู่ใน `FOE` · ระดับเมืองอยู่ใน `TIER` · แปลงที่ดินคำนวณเองใน `LOTS` · ภารกิจอยู่ใน `QUEST` · เรื่องป่วนอยู่ใน `TROUBLE` · เหตุผลที่ต้องยืมของแต่ละชิ้นอยู่ใน `STORY` และจดหมายจากเจ้าของบ้านอยู่ใน `NOTE` · เซฟอยู่ที่ `duckVillage1` ใน localStorage
- รายได้: วิดีโอแลกรางวัล (`watch`) และร้านค้า (`SHOP` `PASS` `STARTER`) ไม่มีโฆษณาคั่น · ฝั่งแอปอยู่ใน `DuckStore.java` (AdMob + Play Billing)
- APK แบบ debug ใช้โฆษณาทดสอบของ Google และจำลองการซื้อ ไม่คิดเงินจริง

## ก่อนขึ้น Google Play

1. `gradle -PduckPlay=true bundleRelease` (หรือ workflow "Google Play bundle") ได้ AAB ที่ใช้รหัสแอปและหน่วยโฆษณาจริงของ Pot Duck ไฟล์ยังไม่เซ็น ต้องเซ็นด้วย upload key เดิม และเพิ่ม versionCode ทุกครั้งที่ส่งใหม่
2. AdMob → Privacy & messaging: สร้างข้อความ GDPR (แสดงเฉพาะประเทศที่กฎหมายบังคับ)
3. Play Console → สินค้าในแอป (ซื้อซ้ำได้): `starter` $2, `pass_7` $3, `pass_30` $8, `gems_1000` $1, `gems_5500` $5, `gems_12000` $10, `gems_26000` $20
4. เซ็นด้วยกุญแจ release และแจ้งข้อมูลโฆษณา/การซื้อใน Data safety

## ระบบแพตช์

ทุกครั้งที่เปิดแอป แอปจะโหลด `app/src/main/assets/index.html` จาก branch `main` ถ้า `<meta name="game-version">` สูงกว่าตัวในเครื่อง
ปล่อยแพตช์: แก้ `src/game.html` → เพิ่มเลข `game-version` → รัน build → push เข้า `main`

ชื่อแอป ไอคอน และหน้าโหลดเปลี่ยนได้เฉพาะตอนติดตั้ง APK ใหม่ (GitHub Actions → DuckVillage-debug-apk)
ถ้าแพตช์ต้องใช้แอปรุ่นใหม่ ให้ตั้ง `<meta name="app-min">` เป็น versionCode ขั้นต่ำ · `signing/test-key.p12` เป็นกุญแจทดสอบเท่านั้น

## หลักการออกแบบ

เกมต้องเล่นง่าย: แกนหลักคือการสร้างเมืองและสร้างป้อมรับภัย แตะอย่างเดียว ไม่มีแพ้ถาวร แถบภารกิจพาไปขั้นถัดไปได้เสมอ ข้อความสั้น 1–2 ประโยค ทุกอย่างที่ให้ทำต้องมีเหตุผลในเรื่อง

## Construction time and gems (patches 167-169)

Things that cost up to 60 coins take 4-10 seconds, so the first minutes stay quick. Above that a job takes `cost ^ 1.1` seconds, at most
12 hours; defences take 40% of that (`workSec`, `siteSec`). Time runs while the game is closed, and a building keeps working during an upgrade.
Two builder ducks work at once; a third and fourth cost 800 and 1,600 gems. Gems finish a job (`hurry`: 5 x minutes ^ 0.8, at least 5), a video takes
off 30 minutes and can be repeated. The Mayor teaches gems, videos and the x3 button once each (`teach`), with the first gem finish and the first x3 free.
Free gems: 50 at the start, 3 per goal (`GEM_Q`), 20/40/60 per town rank: about 305 in the whole game, while finishing every job would cost about 6,750
(patch 168: 850 free against 660, so nobody ever ran short).
Bot runs of the whole game: about 56 hours of clock time without videos, 2 hours with a video on every job (about 160 videos).

## Tourists (patch 172)

From the ninth goal on, a boat brings three ducks to the pier, 12 minutes after the last one left; it waits until the player welcomes it. They ask for 2 or 3
buildings the town already has, the Mayor walks them there, and they leave a box: coins (3 minutes of income) 55%, 5 gems 25% (at most 3 times a day), or the rare
souvenir of their country 20% (always in the first box). A video triples it. If the video fails, the box stays. Souvenirs are `sv_*` in `B`, counted in `S.sv`, placed as decor.
Code: `S.tour` (saved), `T9` (what is on screen), `tourTick`, `rollGift`, `openGift`.

## Sky (patches 170-171)

A day lasts 10 minutes (about 3 of them night) and the weather changes every 2, both from the clock since `S.sky0`; the first five spells show every kind once.
It is only for show: income, growing, shipping and burglars never depend on it (patch 171 removed the bonuses).
Drawing is in `drawSky`: one tint, lights (off when power is short), then rain, snow, wind or sun rays.

## Neighbours (patch 167)

`server/duck_village.sql` holds the tables (`dv_towns`, `dv_friends`, `dv_raids`) and the one function the game may call, `dv_call`.
They live in the Supabase project shared with Duck Clans; nothing of that game is touched. `server/duck_village_bots.sql` adds ten towns
that the game labels as computer towns.

- Opens at 14 ducks with a market, and only after the player agrees to join. Settings has a button to leave, which deletes the server data.
- The server rolls the dice: 6% risk + 2.5% per guard level, +5% for each thing taken. Stealing back halves it.
- Caught: the bag is lost and the fine goes to the owner (at most 300 coins or a quarter of the thief's coins).
- Limits: 5 free trips a day, 5 more by video, one trip per town every 4 hours, and a shield after 3 thefts in 8 hours.
- Names are drawn from word lists so players cannot write anything to each other.
- Coins and goods still live in the phone's save, so a hacked phone can cheat itself. The dice and the history cannot be changed from the game.
- For Google Play: the Data safety form must now say that the town's layout, goods and coins are sent to a server under a random ID.

# โมเดลอาณาจักรเกาะ

ปั้นและจัดท่าใน Blender แล้วเรนเดอร์เป็นภาพโปร่งใสสำหรับแผนที่ Canvas ใน Android WebView ตัวละครใช้แอตลาสเดียวต่อคน ท่าเดินห้ามุมกล้องใช้ร่วมกับการกลับภาพซ้ายขวาเพื่อแสดงแปดทิศ ส่วนอาคารแต่ละหลังมีแอตลาสแยกฐาน โครง และชิ้นบนสำหรับจังหวะประกอบ

รันจากรากรีโปด้วย Blender 4.3 และ Python ที่ติดตั้ง Pillow

```sh
blender -b --python-exit-code 1 -P art/models/islanders.py
blender -b --python-exit-code 1 -P art/models/village.py
python art/models/pack.py
python tools/build.py
```

ตั้ง `ISLAND_RENDER_DIR` เพื่อเลือกที่เก็บเฟรมระหว่างเรนเดอร์ ค่าเริ่มต้นคือ `/tmp/island-renders`

[ดูตัวละครและหมู่บ้านที่เรนเดอร์แล้ว](../island-village-preview.webp)

ตัวหลินใช้ภาพต้นแบบห้ามุมใน `lin/turnaround.webp` เป็นสีผิวของโมเดล แต่ละมุมมีรูปตัดหัว ลำตัว แขน และขาใน `lin/profiles.py` ตรงกับภาพต้นแบบ ส่วน `lin/character.py` ประกอบรูปทรง จัดข้อพับ และเรนเดอร์ท่าเดินกับท่าทำงานทั้ง 80 เฟรม

[ดูหลินตอนเดิน ตัดไม้ ตอกค้อน และเก็บของ](lin/motion.webp)

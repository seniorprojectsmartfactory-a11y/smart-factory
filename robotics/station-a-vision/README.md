# Station A · ต้นแบบทดสอบ Vision QC

ทดสอบนับบล็อกสีส้มและแหวนสีน้ำเงินในกรอบตรวจจากภาพนิ่งหรือกล้อง RealSense D435i โดย Set A ใช้บล็อก 3 ชิ้น และ Set B ใช้บล็อก 2 ชิ้นกับแหวน 1 ชิ้น

สำหรับงานแยกขวด Singha และ Crystal ดู [แผนเก็บภาพ ตีกรอบ และเทรน YOLO สำหรับ Lab](../updates/2026-12-06-station-a-bottle-dataset.md)

## รันบน Windows

เปิด PowerShell ในโฟลเดอร์นี้ ใช้ Python 3.12 ตามคู่มือสถานี A

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

เก็บภาพสีจากกล้องจริงทีละตัว หากเสียบหลายตัวพร้อมกันให้ระบุหมายเลขเครื่องด้วย `--serial`

```powershell
.\.venv\Scripts\python.exe packing_qc.py --camera --capture-only sample-b.png
```

ทดสอบจากภาพนิ่งก่อน แล้วใช้กรอบและค่าที่ปรับแล้วกับภาพสด

```powershell
Copy-Item inspection.example.json inspection.lab.json
.\.venv\Scripts\python.exe packing_qc.py --image sample-b.png --recipe B --roi 100 60 440 360 --config inspection.lab.json --output qc-b.png
.\.venv\Scripts\python.exe packing_qc.py --camera --recipe B --roi 100 60 440 360 --config inspection.lab.json --output qc-live.png
```

ROI คือ `X Y W H` วัดจากภาพจริง ตัวเลขในคำสั่งและช่วง HSV กับพื้นที่ในไฟล์ตัวอย่างเป็นค่าเริ่มต้นสำหรับการทดสอบ ปรับจากภาพจริงชุดแรก แล้วตรวจซ้ำด้วยภาพอีกชุด รวมออเดอร์ถูก กล่องเปล่า ของขาด ของเกิน และชิ้นงานติดขอบหรือแตะกัน

ผล JSON มี `PASS` (exit 0), `FAIL` หรือ `HOLD` (exit 1) และ `ERROR` (exit 2) ตัวตรวจใช้สี พื้นที่และรูปทรง โดยคาดว่าบล็อกค่อนข้างเป็นสี่เหลี่ยมจัตุรัส และแหวนเห็นรูตรงกลางชัด ชิ้นงานที่ตัดขอบ ROI หรือมีรูปทรงที่ไม่ตรงเกณฑ์จะขึ้น `HOLD` ให้ตรวจซ้ำ ชิ้นสีเดียวกันที่ซ้อนจนเหลือเงารูปชิ้นเดียวอาจยังนับรวมได้ และวัตถุสีนอกช่วง HSV อาจไม่ถูกนับ ยืนยันกับภาพจริงก่อนใช้ผลกับไลน์

เครื่องมือนี้ส่งผลตรวจเพื่อทดสอบในแล็บ ส่วนลำดับปิดฝาและปล่อย AMR เป็นงาน Integration ตาม [handoff สถานี A](../../docs/roles/amr-kitting-station-a-handoff.md) ดู [คู่มือตั้งกล้อง](../../docs/station-a-camera-setup-windows.md) และ [ผลทดสอบภาพสด RGB](../station-a-realsense-rgb.md)

## ทดสอบวัตถุในกล่องด้วยมือถือ

ใช้ RealSense ถ่ายภาพกล่องว่างและภาพที่วางมือถือ โดยคงตำแหน่งกล้อง กล่อง ความละเอียด และแสงให้เหมือนกัน กำหนด ROI จากพื้นด้านในกล่อง ตัวเลขด้านล่างเป็นตัวอย่าง

```powershell
.\.venv\Scripts\python.exe packing_qc.py --camera --capture-only empty.png
.\.venv\Scripts\python.exe box_presence.py --baseline empty.png --camera --roi 100 60 440 360 --output presence.png
```

ถ้ามีภาพจาก RealSense ที่บันทึกไว้แล้ว ใช้ `--image phone.png` แทน `--camera` ทดสอบกล่องว่างอีกครั้งโดยใช้เฟรมใหม่ แล้วลองมือถือที่กลางกล่องและใกล้ขอบ ROI ผลสำเร็จเป็น JSON ที่มีสถานะ `EMPTY` หรือ `PRESENT` โปรแกรมวัดความเปลี่ยนแปลงของภาพ จึงใช้มือถือเป็นวัตถุทดสอบได้ แสง เงา หรือกล่องที่ขยับอาจทำให้ขึ้น `PRESENT` ได้เช่นกัน

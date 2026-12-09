# Station A · ต้นแบบทดสอบ Vision QC

ทดสอบนับบล็อกสีส้มและแหวนสีน้ำเงินในกรอบตรวจจากภาพนิ่งหรือกล้อง RealSense D435i โดย Set A ใช้บล็อก 3 ชิ้น และ Set B ใช้บล็อก 2 ชิ้นกับแหวน 1 ชิ้น

สำหรับงานแยกขวด Singha และ Crystal ดู [แผนเก็บภาพ ตีกรอบ และเทรน YOLO สำหรับ Lab](../updates/2026-12-06-station-a-bottle-dataset.md)

## ตรวจชุดภาพขวดและลองโมเดลจากภาพนิ่ง

เปิด PowerShell ใน `robotics/station-a-vision` และใช้ Python 3.12 ตั้ง virtual environment แยกสำหรับเครื่องมือชุดขวด

```powershell
$bottleVenv = Join-Path $env:LOCALAPPDATA 'SmartFactory/station-a-bottles-venv'
python -m venv $bottleVenv
$bottlePython = Join-Path $bottleVenv 'Scripts/python.exe'
& $bottlePython -m pip install -r requirements-bottles.txt
```

### ถ่ายภาพและร่างกรอบสำหรับตรวจใน Label Studio

เปิด [Vision QC](http://127.0.0.1:1881/vision-qc-test) ด้วย Edge หรือ Chrome กรอกจำนวนรูปแล้วกด **เริ่มถ่าย** จากนั้นเลือกโฟลเดอร์ปลายทาง หน้าเว็บจะเปิด RealSense RGB หากจำเป็น รอภาพสด และบันทึก JPEG เต็มเฟรมทุก 5 วินาที ใช้ `dataset/negative/` สำหรับฉากที่ไม่มีขวด และเก็บภาพขวดเดี่ยวใต้ `dataset/train/<crystal|singha>/<full|half|empty>/` หรือชุด `val/` จากรอบถ่ายแยก

ใช้ [น้ำหนัก YOLO11n ทางการ](https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11n.pt) หาเฉพาะตำแหน่งขวดในภาพขวดเดี่ยว สคริปต์ลองหลายทิศทางแล้วใช้ชื่อโฟลเดอร์ระบุยี่ห้อ ตัวอย่างนี้รันกับชุดภาพที่เก็บใน Capstone และเขียนผลนอก repo

```powershell
& $bottlePython draft_bottle_boxes.py 'C:\Capstone project 2026\dataset' 'C:\Capstone project 2026\output\bottle-drafts\yolo11n.pt' 'C:\Capstone project 2026\output\bottle-drafts'
```

เพิ่ม `--pilot` เพื่อทำภาพรวมสำหรับตรวจกรอบตัวอย่าง `drafts.json` เก็บ `source`, `score` และ `result` ให้จับคู่ `source` กับ task เดิม แล้วแนบ `result` เป็น Prediction โดยใช้ชื่อคอนโทรล `label` และภาพ `image` [API นำเข้า Prediction](https://api.labelstud.io/api-reference/api-reference/projects/import-predictions) ตรวจว่ากรอบครอบฝาถึงก้นขวดก่อน Submit และวาดกรอบเองในภาพที่ไม่มีผลร่าง

### ติดตามขวดจากภาพสด RealSense

ใช้ `best.pt` ของ YOLO Detect สองคลาสที่กำหนด `0 = singha` และ `1 = crystal` เปิด PowerShell ในโฟลเดอร์นี้และใช้ Python จาก virtual environment ที่ติดตั้ง `requirements-bottles.txt`

```powershell
.\Start-StationABottleTracking.ps1 -PythonPath $bottlePython -Model 'C:\StationA\best.pt'
```

ตรวจ [สถานะบริการติดตาม](http://127.0.0.1:1887/health) แล้วเปิด [Vision QC](http://127.0.0.1:1881/vision-qc-test) บนเครื่องที่เสียบกล้อง กด **เริ่มติดตามขวดสด** หน้าเว็บแสดงกรอบ ยี่ห้อ เลข ID ของ ByteTrack และคะแนนเฉลี่ยจากผลที่ตรงกันหลายเฟรม หากผลยังไม่ตรงกันจะแสดง **ยี่ห้อยังไม่แน่ใจ**

Vision QC ใช้ Node-RED ที่ `1881` และส่งเฟรมไปยัง YOLO/ByteTrack ที่ `127.0.0.1:1887` ในเครื่อง ส่วน `1886` เป็นพอร์ต MiR Gateway ที่ Route Editor ใช้ เมื่อแก้โค้ดปุ่มติดตาม ให้รวมการแก้ `bottle-live-ui.js` ไว้ใน HTML ที่ฝังใน `station-a-realsense-rgb.flow.json` ก่อน deploy

### ตรวจไฟล์จาก Label Studio ก่อนส่งไปเทรน

จัดชุด export ให้มี `data.yaml`, `images/train/`, `images/val/`, `labels/train/` และ `labels/val/` หากมีชุด `test` ให้จัดแบบเดียวกัน ตัวอย่าง `data.yaml` สำหรับกรณีที่ไฟล์ export ใช้ ID 0 กับ Singha

```yaml
train: images/train
val: images/val
test: images/test
names:
  0: singha
  1: crystal
```

ตัดบรรทัด `test` ออกได้สำหรับรอบทดลอง รักษาลำดับคลาสให้ตรงกับ label ที่ Label Studio export เครื่องมือนี้รับพาธแบบโฟลเดอร์ และแก้พาธสัมพัทธ์จากโฟลเดอร์ของ `data.yaml` หรือ `path` ที่ระบุในไฟล์ ตั้งชื่อรูปแบบ `lab-s02_0042.jpg` โดย `lab-s02` เป็นชื่อรอบถ่ายที่ไม่ซ้ำในชุดข้อมูล

```powershell
& $bottlePython validate_bottle_dataset.py 'D:\StationA\bottles\data.yaml'
```

ผล JSON มีจำนวนภาพและกรอบแต่ละคลาสต่อ split `OK` และ `REVIEW` ออกด้วย exit 0 กรณี `REVIEW` ให้ตรวจรายการรูปที่ขาด label หรือระบุรอบถ่ายไม่ได้ สำหรับรูปพื้นว่างที่ตรวจแล้วสามารถใส่ไฟล์ `.txt` ว่างคู่กับภาพ `INVALID` ออกด้วย exit 1 เมื่อพบกรอบผิด คลาสผิด ภาพหรือ label ไม่เข้าคู่ หรือรอบถ่ายซ้ำข้ามชุด `ERROR` ออกด้วย exit 2 เมื่ออ่านข้อมูลตั้งต้นไม่ได้ ตรวจกรอบและชื่อยี่ห้อด้วยสายตาก่อนเทรนด้วย

### รันโมเดลที่เทรนเสร็จกับภาพหนึ่งไฟล์

ใช้ไฟล์ `best.pt` ของโมเดล YOLO Detect สองคลาสจากการเทรนของทีม เก็บภาพและโมเดลนอกไฟล์ที่ Git ติดตาม

```powershell
& $bottlePython predict_bottles.py --model 'D:\StationA\best.pt' --image 'D:\StationA\lab-s03_0001.jpg' --output 'D:\StationA\lab-s03_0001-overlay.jpg'
```

โปรแกรมเริ่มบน CPU ใช้ `--confidence` ปรับเกณฑ์ขั้นต่ำจากค่าเริ่มต้น `0.25` และใช้ `--device` ระบุอุปกรณ์อื่นเมื่อพร้อม ผล JSON มี `class_name`, `class_id`, `confidence` และพิกัดพิกเซล `box_xyxy` บนภาพต้นฉบับที่จัดทิศทางแล้ว หากไม่พบวัตถุ `detections` จะเป็นลิสต์ว่างและ exit 0 หากโหลดโมเดลหรืออ่านภาพไม่ได้จะได้ `ERROR` และ exit 2 ใช้ภาพพื้นว่าง ขวดเดี่ยว และขวดคู่จากชุดทดสอบเพื่อตรวจผลก่อนเชื่อมภาพสด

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

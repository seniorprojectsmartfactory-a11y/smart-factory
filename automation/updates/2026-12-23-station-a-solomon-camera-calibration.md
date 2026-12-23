# 23 ธันวาคม 2026 · เชื่อมต่อ Solomon กับ AUBO และทำ Stereo Calibration ที่ Station A

**ฝ่าย Automation · Woray · สถานะ ณ สิ้นวัน (ICT)**

เป้าหมายของรอบนี้คือเตรียมระบบกล้อง Solomon AccuPick 3D สำหรับการทำ Option 2 (Stereo Camera Calibration แล้วตามด้วย Vision-to-Robot Calibration) และยืนยันว่าระบบอ่านตำแหน่งจาก AUBO ได้ เพื่อเตรียมงานจัดชุดสินค้าที่ Station A

## ความคืบหน้า

| งาน | ผลตรวจจริง |
|---|---|
| AccuPick 3D | ใช้เวอร์ชัน 4.5.2.905 และมี Flow สำหรับ Capture, PickDrop Config, Recognition, Filters, Robot Script และ Display |
| กล้อง | Windows ตรวจพบ Basler ace USB3 Vision สองตัว และ AccuPick แสดงภาพ Left/Right ได้ |
| PC–AUBO | ตั้งค่า Ethernet ให้อยู่ใน subnet เดียวกันแล้ว Ping ตอบครบ 4/4 ครั้ง (0% loss, 0–1 ms) และทดสอบ TCP 8899 ผ่าน |
| AccuPick–AUBO | Connect ผ่าน AuboSDK ในเวลา 19:02 น. Log ยืนยันการตั้ง TCP/Payload และอ่านตำแหน่งสำเร็จ ตรวจพบ TCP session เป็น Established เวลา 19:07 น. |
| Stereo Calibration รอบแรก | เก็บภาพ 25 ภาพ โปรแกรมคำนวณเสร็จเวลา 19:34 น. Error 0.689148080288756 |
| Stereo Calibration รอบสอง | คำนวณเสร็จเวลา 19:43 น. Error 0.324874764682129 ค่าลดลงประมาณ 52.9% และไฟล์ Calibration บันทึกแล้ว |
| 3D Point Cloud | สแกนแล้วเห็นกระดาน Checkerboard เป็นภาพ 3D โดยยังมีจุดรบกวนรอบบริเวณกระดาน รอวัดความคลาดเคลื่อนของระยะและตรวจความเรียบเพิ่มเติม |
| V2R | ยังอยู่ในแผนงานถัดไป |

คู่มือ Solomon ที่ Lab กำหนดค่า Error แนะนำสำหรับ Stereo Calibration ต่ำกว่า 0.2 ดังนั้นผลรอบสองยังต้องปรับปรุงก่อนใช้สำหรับงาน V2R และ Pick & Place

## การเชื่อมต่อ Robot

การตรวจจาก Windows และ AccuPick ครั้งแรกพบว่ากล้องพร้อมแสดงภาพสด แต่ Robot IP เดิมเป็น loopback และ AUBO ยังอยู่คนละ subnet กับ PC จึงประสานงานกับฝั่ง Robotics ให้เปลี่ยน IP บน Teach Pendant แล้ว Restart ระบบ AUBOPE จน IP ใหม่ทำงานจริง จากนั้นเพิ่มค่า TCP ของ Calibration Pointer ใน AUBO และตั้งหน่วยที่สอดคล้องกันใน AccuPick

หลักฐานจาก System Log ของ AccuPick ในวันที่ 23 ธันวาคม 2026

```text
19:02:49  AuboSDK Connect Successful
19:02:49  setRobotTCP:True
19:02:49  setRobotPayload:True
19:02:49  Model.robotControl.connect Success!
19:02:49  Model.robotControl.getPosJoint Success!
19:09:14  Model.robotControl.getPosJoint Success!
19:34:52  Calibrate success! err: 0.689148080288756
19:43:53  Calibrate success! err: 0.324874764682129
```

แม้ System Log และ TCP session ยืนยันการเชื่อมต่อสำเร็จ หน้า Robot Status ยังแสดง `Disconnected` ในช่วงทดสอบ จึงต้องตรวจสถานะ UI และการอัปเดตค่าตำแหน่งต่อ การเปรียบเทียบพิกัดกับ Teach Pendant แสดงว่าค่าที่อ่านสอดคล้องกับ TCP offset ที่ตั้งไว้ รายละเอียดรุ่น AUBO, ค่าของ Tool และผลเทียบพิกัดอยู่ใน [บันทึกฝ่าย Robotics](../../robotics/updates/2026-12-23-station-a-aubo-connection-and-tool.md)

## วิธีที่ใช้กับ Stereo Calibration

ตั้ง Method เป็น `Camera_Only`, Type เป็น `EyeToHand`, Marker เป็น `Chessboard` และตั้งค่ากระดานเป็น 9 × 6 internal corners ขนาดช่อง 20 × 20 mm ตามค่าที่แสดงในโปรเจกต์ รอเก็บหลักฐานการวัดขนาดช่องจริงเพิ่มเติม

เก็บภาพด้วยการขยับกระดานด้วยมือ ทั้งตำแหน่งในกรอบภาพ มุมเอียง และระดับความสูง ตรวจให้เห็นมุมกระดานจากภาพซ้ายและขวา ลองแก้แสงสะท้อนบนกระดานที่เคลือบผิวก่อน Capture เพราะภาพกล้องขวาในช่วงแรกมีแสงสะท้อนทับช่องดำและขาว

โปรแกรมคำนวณ Camera_Only ได้ทั้งสองรอบ และไฟล์ Stereo Calibration รอบสองมี intrinsic matrices ของกล้องทั้งสองเป็น 3 × 3 แล้ว หลังสแกนสามารถเปิดดู Point Cloud ได้ แต่ยังไม่ทวนสอบระยะทางกายภาพ นอกจากนี้ Log เวลา 11:02 น. มี `Failed to connect projector!` และเวลา 20:11 น. มีแจ้งเตือนว่ากล้อง Basler ทั้งสองตัว Disconnected โดยยังไม่ยืนยันสาเหตุ ต้องตรวจความพร้อมเครื่องจริงเมื่อเริ่ม Lab รอบถัดไป

## ภาพประกอบและหลักฐาน

**ภาพที่ 1 — Flow ของ AccuPick 3D ที่ใช้กับ Station A**

![Flowchart สำหรับ Capture, PickDrop Config, Recognition, Filters, Robot Script และ Display](../../robotics/updates/assets/2026-12-23-station-a/01-accupick-flow.png)

หน้าตา Flow ก่อนตั้งค่า Robot และ Calibration ในวันนี้ แสดงส่วนรับภาพ การตรวจจับ การคัดเลือก และการส่งงานให้ Robot Script

**ภาพที่ 2 — Capture ภาพ Stereo ที่สำเร็จภาพแรก**

![กล้องซ้ายและขวาตรวจพบมุม Checkerboard และตัวนับ Capture เป็น 1](../../robotics/updates/assets/2026-12-23-station-a/06-stereo-first-capture.png)

กล้องทั้งคู่มองเห็นมุมภายในของ Checkerboard หลังแก้แสงสะท้อน ตัวนับ Capture แสดงหนึ่งภาพ

**ภาพที่ 3 — การเก็บภาพรอบแรกครบ 25 ภาพ**

![หน้าจอ Calibration ที่มีตัวนับ 25 และจุดตรวจจับสะสมบนภาพกล้อง](../../robotics/updates/assets/2026-12-23-station-a/07-stereo-25-captures.png)

แสดงการกระจายตำแหน่งมุมที่ระบบเก็บไว้จากภาพหลายท่า ภาพสดบางมุมยังพบแสงสะท้อนที่ต้องปรับปรุง

**ภาพที่ 4 — ผล Stereo Calibration รอบแรก**

![หน้าต่างผล Camera_Only รอบแรก Error 0.689148080288756](../../robotics/updates/assets/2026-12-23-station-a/08-stereo-result-round-1.png)

โปรแกรมคำนวณเสร็จ แต่ Error สูงกว่าเกณฑ์แนะนำในคู่มือ

**ภาพที่ 5 — ผล Stereo Calibration รอบสอง**

![หน้าต่างผล Camera_Only รอบสอง Error 0.324874764682129](../../robotics/updates/assets/2026-12-23-station-a/09-stereo-result-round-2.png)

Error ลดลงประมาณ 52.9% จากรอบแรก เป็นผลล่าสุดที่ยืนยันได้ของวันที่ 23 ธันวาคม

**ภาพที่ 6 — 3D Point Cloud หลัง Stereo Calibration**

![Point Cloud ของระนาบและ Checkerboard พร้อมจุดรบกวนรอบกระดาน](../../robotics/updates/assets/2026-12-23-station-a/10-stereo-point-cloud.png)

เห็นรูปกระดานในข้อมูลสามมิติ และมีจุดรบกวนกระจายอยู่รอบพื้นผิว ต้องตรวจความเรียบและระยะที่ทราบค่าจริงก่อนนำพิกัดไปใช้

**ภาพที่ 7 — แผนเก็บภาพ Calibration รอบที่สาม (ภาพประกอบ AI)**

![แผนตำแหน่งและท่าของ Checkerboard สำหรับ Stereo Camera Calibration](../../robotics/updates/assets/2026-12-23-station-a/11-third-round-pose-guide.png)

ภาพประกอบสร้างด้วย AI เพื่ออธิบายการกระจายตำแหน่งใน Field of View ร่วมของกล้อง การยกขอบ การหมุน และการยกระดับกระดาน โดยยึดกล้องคงที่

## งานถัดไป

1. ตรวจกล้องและ Projector เมื่อเริ่มระบบ รวมถึงยืนยันขนาดช่องจริงและความเรียบของ Checkerboard
2. ทำ Stereo Calibration รอบ 3 ด้วยภาพคุณภาพดี 25 ภาพ ตามแผนด้านล่าง เพื่อให้ Error เข้าใกล้หรือต่ำกว่า 0.2
3. ตรวจ Point Cloud เทียบกับระยะที่ทราบค่าจริง เช่น 5 ช่องของกระดานที่ยืนยันขนาดแล้ว และบันทึกความคลาดเคลื่อน
4. ร่วมกับ Robotics ตรวจค่าของ Calibration Pointer ยืนยันสถานะ UI และทำ V2R ตามคู่มือของ AccuPick รุ่นจริง ก่อนเทรน Singha/Crystal และทดสอบหยิบตาม Order

| ภาพ | ท่าที่กำหนดสำหรับรอบที่สาม |
|---:|---|
| 1–9 | วางราบกระจายกลาง ขอบ และมุมทั้งสี่ของ Field of View ร่วม |
| 10–13 | กลางภาพ ยกขอบซ้าย ขวา บน ล่าง แยกภาพ มุมประมาณ 15° |
| 14–17 | ตำแหน่งมุมทั้งสี่ เอียงกระดานครั้งละประมาณ 15° |
| 18–21 | หมุนกระดานในระนาบตามเข็มและทวนเข็มประมาณ 20° ที่กลาง ซ้าย และขวา |
| 22–25 | ยกกระดานสูงประมาณ 25 mm และเปลี่ยนมุมเอียงซ้าย/ขวา โดยให้ทั้งสองกล้องเห็นมุมครบ |

การทดลองวันนี้ดำเนินการกับอุปกรณ์จริงที่ Lab และใช้ SkyDrive ช่วยตรวจหน้าจอกับเครือข่าย ไม่มีการทดสอบคำสั่งเคลื่อนแขนจาก AccuPick หรือผลหยิบสินค้าที่ตรวจรับแล้ว ซอร์สและ Flow ใน repository ยังไม่มีการแก้ไขจากงานรอบนี้

## เอกสารอ้างอิง

- [แผน Calibration 22 ธันวาคม](../../robotics/updates/2026-12-22-station-a-solomon-aubo-calibration-plan.md)
- [บันทึก Robotics 23 ธันวาคม](../../robotics/updates/2026-12-23-station-a-aubo-connection-and-tool.md)
- Solomon, *Guide for a Basic RBP with Accupick V3*, February 2020, หน้า 12–19 และ 22–23 (คู่มือของ Lab)
- [Solomon AccuPick 3D Catalog](https://www.solomon-3d.com/wp-content/uploads/new_uploads/2020_AccuPick_Catalog_EN_High_0921_update_1007.pdf)

# 23 ธันวาคม 2026 · AUBO i5, การเชื่อมต่อ Controller และ Calibration Pointer ที่ Station A

**ฝ่าย Robotics / Automation · Woray · สถานะ ณ สิ้นวัน (ICT)**

ดำเนินงานต่อจาก [แผนวันที่ 22 ธันวาคม](2026-12-22-station-a-solomon-aubo-calibration-plan.md) โดยตรวจรุ่นแขน แก้ปัญหาเครือข่าย ตั้งค่า Calibration Pointer และยืนยันการอ่านพิกัดจาก AccuPick 3D งานกล้องและผล Stereo Calibration บันทึกใน [รายงาน Automation วันที่ 23 ธันวาคม](../../automation/updates/2026-12-23-station-a-solomon-camera-calibration.md)

## รุ่นอุปกรณ์ที่ยืนยันจาก Teach Pendant

| รายการ | ค่าที่พบ |
|---|---|
| Robot | AUBO i5 (Joint Type I-5) |
| AUBOPE | 4.5.0, build 27 พฤษภาคม 2019 |
| Hardware Revision | V3.2.12 |
| Slave Version | V3.1.0 |
| Extend IO Version | V1.1.4 |
| Software Version ของ Joint 1–6 | 3.0.4 |
| Tool hardware / software | 1 / 1.2.0 |
| Base hardware / software | 8 / 2.3.0 |
| Controller service | TCP 8899 (LISTEN) |
| Vision software | Solomon AccuPick 3D 4.5.2.905, Brand `AuboSDK` |

## แก้ปัญหาการสื่อสาร

- เริ่มแรก Controller และ Ethernet ของ PC อยู่คนละ subnet ทำให้ Ping ไม่สำเร็จ
- AUBOPE สามารถบันทึก IP ใหม่ได้ แต่ `ifconfig` ยังแสดง IP เดิม ในคู่มือของ AUBOPE V4.5 ระบุให้ Restart ระบบหลังบันทึก Network Configuration
- เลือก `eth8` ใน Teach Pendant ตั้ง IP ให้อยู่ใน subnet เดียวกับ PC, Save และ Restart ระบบ เมื่อ IP ใหม่มีผลแล้ว เวลา 13:47 น. Ping ตอบครบ 4/4 ครั้ง (0% loss)
- จากหน้า Server Status พบ process `auboContr` เปิด TCP 8899 และ AUBOPE เชื่อมต่อผ่าน localhost อยู่ จาก PC ทดสอบ `Test-NetConnection` ไปยังพอร์ต 8899 เวลา 18:46 น. ได้ `TcpTestSucceeded = True` ผ่าน Ethernet
- ตรวจพบ AuboAPI.dll และ libserviceinterface.dll ใน AccuPick รุ่นที่ติดตั้ง โดยยังไม่ทดสอบ SDK แยก เพราะไม่พบหลักฐานยืนยัน ABI และรุ่น SDK โดยตรง
- ทดลอง Connect จาก GUI ของ AccuPick หนึ่งครั้ง เวลา 19:02 น. ตามขั้นตอนปกติ หลังตั้งค่าของ Tool และยืนยันว่าแขนหยุดนิ่ง System Log แสดง `AuboSDK Connect Successful`, `setRobotTCP:True`, `setRobotPayload:True` และ `getPosJoint Success!` ต่อมาพบ TCP session ไป AUBO อยู่ในสถานะ `Established`

สถานะข้อความ `Disconnected` บน GUI ยังไม่สอดคล้องกับ System Log และค่า Robot Pose ที่อ่านได้ ต้องตรวจการอัปเดตสถานะเพิ่มเติมก่อนนำไปใช้ในกระบวนการ V2R และการเคลื่อนแขน

## Calibration Pointer และพารามิเตอร์ Tool

หัวชี้ที่ติดตั้งบน Flange เป็นชิ้นงานสีแดงจากการพิมพ์ 3D ใช้เป็นจุดอ้างอิงสำหรับ Calibration วัดความยาวจากหน้าประกบ Flange ถึงปลายหัวชี้ด้วยไม้บรรทัดได้ประมาณ 44 mm และ Woray ประมาณน้ำหนักรวมไว้ 0.3 kg

สร้าง `cal_pointer` ใน Kinematics Cal และ Dynamics Cal แล้วสร้าง Tool `Calibration_Pointer` โดยผูกสองรายการดังกล่าว

| Parameter | AUBOPE | AccuPick 3D |
|---|---:|---:|
| TCP X, Y | 0 m | 0 mm |
| TCP Z | 0.044 m | 44 mm |
| TCP RX, RY, RZ | 0° | 0° |
| Payload | 0.30 kg | 0.30 kg |
| Gravity Center X, Y | 0 m | 0 mm |
| Gravity Center Z | 0.010930 m | 10.93 mm |

ค่า Gravity Center Z เป็นผลคำนวณประมาณจากแบบจำลองฐานทรงกระบอก แกนทรงกระบอก และปลายกรวย โดยสมมติวัสดุมีความหนาแน่นสม่ำเสมอ ใช้สูตร `Z_CoG = Σ(V_i × z_i) / ΣV_i` ได้ประมาณ 10.93 mm ค่า TCP, น้ำหนัก, ทิศแกน และ CoG ยังรอตรวจสอบจริงกับอุปกรณ์ และต้องให้ผู้ดูแล Lab ยืนยันก่อนทดสอบการเคลื่อนแขนหรือเปลี่ยนเครื่องมือ

## ภาพประกอบและหลักฐาน

**ภาพที่ 1 — หัวชี้ที่ติดตั้งบนปลายแขน AUBO i5**

![หัวชี้ Calibration สีแดงติดตั้งบนหน้า Flange ของ AUBO](assets/2026-12-23-station-a/02-calibration-pointer-installed.jpg)

หัวชี้ที่ใช้สำหรับกำหนดจุด TCP และเตรียมตรวจพิกัดในการทำ V2R

**ภาพที่ 2 — การวัดระยะหัวชี้ด้วยไม้บรรทัด**

![วัดระยะจากหน้า Flange ไปยังปลายหัวชี้](assets/2026-12-23-station-a/03-calibration-pointer-length.jpg)

ใช้วัดระยะ TCP เบื้องต้นประมาณ 44 mm สำหรับตั้ง Kinematics ของ Tool

**ภาพที่ 3 — Tool Calibration บน Teach Pendant**

![หน้า Tool Cal ของ AUBO แสดง Calibration_Pointer](assets/2026-12-23-station-a/04-aubo-pointer-tool-config.jpg)

แสดง Tool `Calibration_Pointer` ที่บันทึกสำเร็จ พร้อม Kinematics/Dynamics ชื่อ `cal_pointer` และค่า TCP, Payload, CoG เบื้องต้นที่ใช้ทดสอบการเชื่อมต่อ

**ภาพที่ 4 — ตำแหน่งของ AUBO ที่อ่านจาก Teach Pendant**

![Real Robot หน้า Robot Teaching ที่เลือก flange_center และกรอบ Base แสดง pose และ Joint 1–6](assets/2026-12-23-station-a/05-aubo-flange-pose.jpg)

ใช้ค่า Flange pose และ Joint J1–J6 ในกรอบ Base เป็นหลักฐานอ้างอิงสำหรับตรวจเทียบพิกัดที่ AccuPick อ่านได้

## ตรวจเทียบ Robot Pose

ภาพ Teach Pendant ในโหมด Real Robot แสดง Target `flange_center` และ Reference Coord System `Base` ส่วน AccuPick ใช้ TCP offset 44 mm ตามแกน Z ของ Tool เมื่อคำนวณการแปลงจาก Flange pose ไปยังปลายหัวชี้ ได้ผลดังนี้

| แกน | AUBO หลังชดเชย TCP (mm) | AccuPick (mm) |
|---|---:|---:|
| X | 33.308 | 33.31 |
| Y | -568.106 | -568.11 |
| Z | 582.402 | 582.40 |

| Joint | AUBO (°) | AccuPick (°) |
|---|---:|---:|
| J1 | 80.114458 | 80.11 |
| J2 | 7.982184 | 7.98 |
| J3 | -88.050680 | -88.05 |
| J4 | -103.427704 | -103.43 |
| J5 | -86.324473 | -86.32 |
| J6 | 3.614796 | 3.61 |

ค่าคำนวณของ TCP สอดคล้องกันในระดับการปัดเศษของหน้าจอ และ Joint ทั้งหกตรงกันเมื่อปัดเป็นทศนิยมสองตำแหน่ง หลักฐานเป็นภาพก่อนและหลัง Connect ในท่าเดียวกันตามที่ผู้ใช้งานรายงาน ยังต้องตรวจสถานะและการอ่านค่าใหม่ร่วมกับ Teach Pendant ก่อนเริ่ม V2R

## สิ่งที่ต้องทำต่อ

- ตรวจความพร้อมของ Calibration Pointer จากการวัดจริงและตรวจให้ตรงกับ Tool ที่เลือกใช้งาน
- ตรวจว่า Robot Status และการอ่านตำแหน่งใน AccuPick อัปเดตได้ต่อเนื่อง
- ร่วมกับ Automation ปรับปรุง Stereo Camera Calibration และตรวจ Point Cloud ก่อนทำ Vision-to-Robot Calibration
- เมื่อตรวจรับ V2R แล้วจึงดำเนินงานทดลองหยิบสินค้า Singha/Crystal ตาม Order ร่วมกับผู้ดูแล Lab

การทดสอบในวันนี้ครอบคลุมเครือข่าย การเชื่อมต่อ และการอ่านตำแหน่ง การเชื่อม AccuPick มีการตั้งค่า TCP/Payload ตาม System Log แต่ยังไม่ได้สั่งเคลื่อนแขนหรือทดสอบ Pick & Place จาก AccuPick ข้อมูล IP จริงและเลขประจำอุปกรณ์เก็บไว้ในพื้นที่งาน Lab

## เอกสารอ้างอิง

- [AUBO-i5 & CB4 User Manual V4.5.0](https://www.aubo.cz/download/99ca41f6ce2c71dee58aefcea1587a80/aubo-i5-cb4-user-manual-v4-5-0-20190425.pdf) — การตั้งค่า Network และ Tool Calibration
- [AUBO PE Reference Guide](https://www.aubo.cz/download/dfbb6092c5064c2e2f44be5c06cafe81/912535945-auborpereferenceguide-181011.pdf) — TCP และ Payload/Center of Gravity
- [Solomon AccuPick 3D Catalog](https://www.solomon-3d.com/wp-content/uploads/new_uploads/2020_AccuPick_Catalog_EN_High_0921_update_1007.pdf) — รายชื่อแบรนด์หุ่นยนต์ที่รองรับ

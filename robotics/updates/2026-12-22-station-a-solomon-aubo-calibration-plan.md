# 22 ธันวาคม 2026 · แผน Calibration Solomon กับ AUBO ที่ Station A

**ฝ่าย** Robotics / Automation · **เป้าหมายวันนี้** เชื่อมกล้องกับ Cobot และตรวจสอบพิกัดสำหรับการหยิบสินค้า

## รายงานวันที่ 21 ธันวาคม

- Woray รายงานว่าติดตั้งโต๊ะ, กล้อง Solomon และ Cobot ยี่ห้อ AUBO เรียบร้อยแล้วที่ Lab
- รุ่นของ AUBO, Controller, Software/Firmware Version และรุ่นของ Solomon ยังรอยืนยันจากอุปกรณ์จริง
- ยังไม่มีผลทดสอบการสื่อสารหรือ Calibration ที่ยืนยันแล้ว และยังรอยืนยันว่า AUBO จะใช้แทน UR ตั้งโต๊ะสำหรับวันสอบหรือไม่

## แผนวันที่ 22 ธันวาคม

- [ ] ตรวจรุ่น AUBO และหน้า About ของ Teach Pendant รวมถึงรุ่นกล้องและโปรแกรม Solomon ที่ติดตั้ง
- [ ] ตรวจคู่มือและความเข้ากันได้ของ Solomon กับ AUBO รุ่นจริง เลือกวิธีเชื่อมต่อให้ตรงกับ Controller (AUBOPE รุ่นเดิม หรือ ARCS/AuboStudio/AUBO SCOPE ตามรุ่น)
- [ ] ตรวจการเชื่อมต่อและทดลองอ่านสถานะ/ตำแหน่ง TCP หรือ flange ของ Cobot จากเครื่อง Lab ก่อน ให้ SkyDrive ช่วยตรวจ Software, SDK และเตรียมสคริปต์อ่านข้อมูลตาม API ที่รองรับ
- [ ] ทำ Calibration กล้องกับแขนร่วมกับผู้ดูแล Lab หากกล้องติดตั้งคงที่เหนือโต๊ะ ให้ตรวจว่าโปรแกรม Solomon ใช้ Eye-to-Hand และเลือกขั้นตอนของรุ่นจริง ตรวจ TCP, หน่วยพิกัด และชุด calibration target ให้ตรงกัน
- [ ] บันทึกไฟล์ Calibration แล้วตรวจตำแหน่งอ้างอิงที่ไม่ได้ใช้หา Calibration ร่วมกับผู้ดูแล Lab เก็บภาพ ผลพิกัดและค่าคลาดเคลื่อนตามเกณฑ์ที่ทีมกำหนด

## การใช้ SkyDrive วันนี้

ให้ SkyDrive ช่วยค้นและอ่านคู่มือที่ตรงกับเวอร์ชัน ตรวจตัวเลือกใน Solomon และ AUBO, ร่างคำสั่งหรือสคริปต์ที่จำเป็นสำหรับการตรวจการสื่อสารและอ่าน pose, อธิบายผลทดสอบ และช่วยจัดทำบันทึก Calibration การสั่งเคลื่อนแขนจริงให้ดำเนินการผ่านขั้นตอนของผู้ดูแล Lab หลังตรวจความพร้อม

## สิ่งที่ต้องส่งต่อ

- Robotics → Database: ชนิดข้อมูลตำแหน่งและผลการทำงานที่ AUBO/Solomon รองรับจริง
- Robotics → Simulation: ภาพการติดตั้งและตำแหน่งอุปกรณ์ที่ยืนยันแล้ว
- งานถัดไปเมื่อ Calibration ผ่าน: Train/ทดสอบ Singha และ Crystal จากนั้นทดสอบหยิบตาม Order ทีละหนึ่งขวด เพื่อเตรียมเดโมวันที่ 28 ธันวาคม เวลา 12:00 น.
- ผลตรวจรับวันนี้จะบันทึกตามผลที่เกิดขึ้นจริง ยังไม่มีการเปลี่ยนโค้ดอุปกรณ์ในบันทึกรอบนี้

## เอกสารอ้างอิง

- [Solomon AccuPick 3D — รายชื่อแบรนด์หุ่นยนต์ที่รองรับ รวม AUBO](https://www.solomon-3d.com/wp-content/uploads/new_uploads/2020_AccuPick_Catalog_EN_High_0921_update_1007.pdf)
- [AUBO SDK Overview](https://developer.aubo-robotics.cn/en/guide_sdk/1_introduction.html)
- [AUBO Python SDK Installation](https://developer.aubo-robotics.cn/en/guide_sdk/4_dev_preparation/2_installation.html)
- [AUBO Vision Application Manual — Calibration](https://developer.aubo-robotics.cn/en/application_manual/vision_manual/index.html)

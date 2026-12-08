# AMR Control Web App

พื้นที่ซอร์สและแผนงานหน้าควบคุม AMR ของทีม Dashboard

หน้า Route Lab เชื่อม MiR .112 และ .130 ผ่าน local gateway ที่ `127.0.0.1:1886` อ่านสถานะ/แผนที่ได้ทั้งสองตัว การเริ่ม Mission ปกติยังจำกัดไว้ที่ .130 ส่วนปุ่มทดสอบเสียง Beep จะสร้าง Mission ซ่อนชื่อ `Dashboard Beep 1s` ที่มีเฉพาะ `sound` 1 วินาที, `wait` และ `sound_stop` จากนั้นส่งเข้าคิวเมื่อหุ่น Ready/Idle, ไม่มีงานค้าง และไม่มี joystick คุม เปิดใช้เฉพาะเครื่องด้วย `MIR_SOUND_TEST_ENABLED=true` ใน `.env`; ค่าตัวอย่างใน [`.env.example`](../../.env.example) ปิดไว้โดยค่าเริ่มต้น

| ฟังก์ชัน | ซอร์สและสถานะใน repo |
|---|---|
| Save Mission / Route Editor | [ต้นแบบหน้าวางเส้นทาง](curve-preview.html) และ [flow](../../database/node-red/amr-lab/amr-route-editor.flow.json) มีหน้าวาดเส้นทาง งานบันทึกภารกิจลงฐานกลางอยู่ในแผน |
| Joystick | [ต้นแบบหน้าจอ](joystick-preview.html) และ [flow](../../database/node-red/amr-lab/amr-joystick.flow.json) สำหรับ AMR จำลองสามคัน ช่องทางควบคุมรถจริงรอการยืนยันใน Lab |
| Tap-to-Go | [หน้าจอ](tap-to-go.html), [flow](../../database/node-red/amr-lab/amr-tap-to-go.flow.json) และ [ตัววางแผน](../../robotics/amr/route-lab/tap-to-go-planner.cjs) มีผลทดสอบเส้นทางจำลอง |
| Map Zones & Points | [ผัง Floor 9](../../robotics/amr/route-lab/maps/floor9/README.md) พร้อมใช้เป็นฐาน งานแก้โซน จุดจอด และจุดชาร์จอยู่ในแผน |
| Fleet Schedule / Save Workflow | รายละเอียดและผลตรวจรับอยู่ใน [AMR Handoff](../../docs/roles/amr-handoff.md) |

เปิดหน้าที่ส่งผลผ่าน API ด้วย [Node-RED AMR Lab](../../README.md) ส่วน Live Map เดิมอยู่ใน [Node-RED flows](../../database/node-red/flows.json) ที่เส้นทาง `/smart-factory/live-map`

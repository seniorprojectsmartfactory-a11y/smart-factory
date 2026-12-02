# AMR Lab รุ่นที่ใช้ในเครื่อง

- หน้า Route Editor ที่ใช้งานอยู่เปิดที่ `http://127.0.0.1:1881/amr/route-editor` ซอร์ส HTML อยู่ใน [Dashboard](../../../../dashboard/web-app/lab-local/route-editor.html) และ [ไฟล์ Node-RED](amr-route-editor.flow.json) เป็น export ของแท็บที่ให้บริการหน้านี้ ก่อนนำเข้าใน runtime เดิมให้ตรวจว่ามีแท็บ ID `capstone-amr-route` หรือ route เดียวกันอยู่แล้วหรือไม่
- หากต้องเปิดบริการจัดการบัญชีในอีกเครื่อง Windows ให้รัน `node amr-credentials/server.cjs` จากโฟลเดอร์นี้ แล้วเปิด `http://127.0.0.1:1886/` บริการฟังที่ loopback และ API สำหรับ Route Editor อนุญาต origin พอร์ต 1881 เท่านั้น ใช้ Node.js และ Windows PowerShell บนบัญชี Windows ที่เข้าถึงข้อมูลบัญชีเดิมได้
- บัญชีเก็บผ่าน Windows DPAPI ในโฟลเดอร์ผู้ใช้ของเครื่อง Lab ตั้งค่าบัญชีของแต่ละคันผ่านหน้าเว็บ ชุดซอร์สนี้ไม่มีไฟล์บัญชี ค่า Authorization หรือไฟล์ .env
- Route Editor อ่านรายการ Mission ของ .167 และอ่านตำแหน่งกับแผนที่จริงของ .105, .167 และ .130 แผนที่สดแสดงเฉพาะคันที่อ่านตำแหน่งได้ หมุด .130 บนผังชั้น 9 ใช้การเทียบภาพแบบประมาณ
- เส้นทางที่ผู้ใช้วาดหรือบันทึกใน Route Editor อยู่ใน localStorage ของเบราว์เซอร์ ชุด export นี้มีซอร์สหน้าและ flow ไม่มีข้อมูล Mission ส่วนตัวจากเบราว์เซอร์ ปุ่มทดลองเส้นทางทำงานในโหมดจำลอง

## ค่าตั้งสำหรับเครื่อง Lab

IP ในชุดซอร์สนี้เป็นตัวอย่างจากช่วง 192.0.2.0/24 และ Map ID กับจุดอ้างอิงเป็นตัวอย่าง ก่อนเปิดใช้งานจริง ให้ตั้งค่า IP ของแต่ละคันในสำเนาบนเครื่อง Lab ให้ตรงกันในตัวแปร robots ของ Joystick Test, รายการ IP และค่าเริ่มต้นใน server.cjs และ Read-MiRMissions.ps1, รวมทั้ง HTML และ flow ของ Route Editor ตัวช่วยที่อ่านข้อมูลบัญชี MiR105 เดิมต้องใช้ IP คันเดียวกันใน MiRCredentialStore.ps1 และ web-credentials.cjs

ตั้งค่า Map ID กับจุดอ้างอิงที่ Lab ยืนยันใน floor9Anchors ของ Joystick Test และ drawFloorPosition ของ Route Editor แล้วให้ HTML ใน Node-RED template ตรงกับซอร์ส หน้า Joystick Test อยู่ที่ http://127.0.0.1:1886/amr/joystick-test เมื่อเริ่มบริการบัญชี หน้านี้อ่านสถานะจริงและแสดงแป้นทดสอบอินพุตจำลอง โดยยังไม่มีการส่งคำสั่งขับผ่านแป้น Dashboard

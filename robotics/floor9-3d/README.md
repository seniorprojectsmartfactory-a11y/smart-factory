# Floor 9 Robotics Flow 3D

เดโม Capstone สำหรับแสดงลำดับการส่งตะกร้าของ AMR และ UR ในเบราว์เซอร์

## เปิดเดโมในเครื่อง

ต้องมี Node.js และ npm จากโฟลเดอร์หลักของ repo ให้รัน

```bash
cd robotics/floor9-3d
npm ci
npm run dev
```

เปิด [http://127.0.0.1:5173/](http://127.0.0.1:5173/) หรือ URL ที่ Vite แสดงใน Terminal

เลือกฉากได้จากเมนูในเว็บ

- ส่งตะกร้า A–B–C
- UR จัดชุด A/B และตรวจด้วยกล้อง
- สถานี A จัดชุดและรับตะกร้าขึ้น MiR200

สำหรับตรวจ production build ให้รัน `npm run build` แล้วใช้ `npm run preview` เปิดผลลัพธ์

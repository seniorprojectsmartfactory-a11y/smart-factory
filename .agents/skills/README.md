# ForAI System Skills สำหรับ Smart Factory

สกิลส่วนกลางของทีมอยู่ใน .agents/skills/ ให้เลือกตามงานที่ได้รับจาก PROJECT_OVERVIEW.md และเอกสารของฝ่าย

| สกิล | ใช้เมื่อ |
|---|---|
| [Acceptance Gate](acceptance-gate/SKILL.md) | งานสำคัญที่ต้องตรวจเทียบกับคำขอเดิมและสรุปหลักฐานก่อนส่ง |
| [Code Review](code-review/SKILL.md) | รีวิว diff หรือ PR โดยแยกความถูกต้องตามโจทย์ออกจากมาตรฐาน repo |
| [Pstack for Yamato](pstack-yamato/SKILL.md) | ไล่สาเหตุบั๊กและตรวจซ้ำจากอาการเดิม เช่น Node-RED flow, Dashboard หรือการเชื่อมข้อมูล |
| [RTF Loop](rtf-loop/SKILL.md) | งานที่ขอให้วนรีวิว ทดสอบ แก้ และตรวจซ้ำ |
| [GitHub SF](smart-factory-github/SKILL.md) | บันทึก ส่ง หรือดึงงานของ Smart Factory ตามฝ่าย |

เปิด repo เป็น workspace ให้ AI แล้วเรียกชื่อสกิลที่เกี่ยวข้อง หากเครื่องมือนั้นไม่โหลดสกิลจาก repo ให้อ่าน SKILL.md ที่ลิงก์ไว้โดยตรง ตัวอย่างคำสั่ง “ใช้ Acceptance Gate ตรวจก่อนส่งงาน Dashboard นี้”

Acceptance Gate ใช้ Python 3 จาก root ของ repo ให้เรียก python .agents/skills/acceptance-gate/scripts/acceptance_gate.py --help เพื่อดูคำสั่ง เก็บ baseline และหลักฐานในพื้นที่งานของตน

Pstack for Yamato ใช้หัวข้อในสกิลเป็นแบบรายงานได้ ให้ใช้กติกาของ checkout นี้ในการกำหนดขอบเขตงานและสิทธิ์ ส่วน RTF Loop มีเอกสารประกอบอยู่ในโฟลเดอร์ references ของสกิล

ต้นฉบับของชุดนี้มาจาก Systems/skills ใน ForAI สกิลแต่ละตัวเก็บไฟล์ต้นฉบับและเอกสารประกอบไว้ใน repo เพื่อให้ทีมเปิดใช้งานจาก checkout ได้

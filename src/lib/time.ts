// DB เก็บ UTC เสมอ / หน้าเว็บแสดงเวลา Asia/Bangkok (GMT+7, ไม่มี DST)
export const TZ = "Asia/Bangkok";

// ตั้งค่าเวลาเปิดรับงาน (แก้ได้ตามต้องการ)
const OPEN_HOUR = 9;          // เริ่มคิวแรก 09:00
const LAST_START_HOUR = 18;   // เริ่มคิวสุดท้าย 18:00
const STEP_MINUTES = 60;
const MIN_LEAD_HOURS = 2;     // ต้องจองล่วงหน้าอย่างน้อย 2 ชม.

export type Interval = { start: Date; end: Date };
export type Slot = { start: Date; end: Date; available: boolean };

export const bkkToUtc = (date: string, time: string) =>
  new Date(`${date}T${time}:00+07:00`);

export const todayBkk = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); // yyyy-mm-dd

export const formatTimeBkk = (d: Date | string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(d));

export function dayRangeUtc(date: string) {
  const start = bkkToUtc(date, "00:00");
  return { start, end: new Date(start.getTime() + 24 * 3600 * 1000) };
}

export function generateSlots(
  date: string,
  durationMin: number,
  unavailable: Interval[],
  now = new Date()
): Slot[] {
  const slots: Slot[] = [];
  const earliest = now.getTime() + MIN_LEAD_HOURS * 3600 * 1000;
  for (let m = OPEN_HOUR * 60; m <= LAST_START_HOUR * 60; m += STEP_MINUTES) {
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    const start = bkkToUtc(date, `${hh}:${mm}`);
    const end = new Date(start.getTime() + durationMin * 60000);
    const clash = unavailable.some((u) => start < u.end && end > u.start);
    slots.push({ start, end, available: start.getTime() >= earliest && !clash });
  }
  return slots;
}

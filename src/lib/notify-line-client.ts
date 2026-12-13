// เรียก /api/notify-line แบบ fire-and-forget: ไม่รอผล ไม่ throw ไม่กระทบการจอง
// (ไม่มีความลับของ LINE ในไฟล์นี้ — token อยู่ฝั่ง server เท่านั้น)
export type NotifyLinePayload = {
  code: string;
  customerName: string;
  packageName: string;
  startUtc: string;
  endUtc: string;
  depositAmount: number;
  totalAmount: number;
  currency: "THB" | "USD";
  paymentMethod: string;
  contactChannel: string;
  contactValue: string;
  location: string | null;
  notes: string | null;
  slipAttached: boolean;
  locale: string;
  people?: number;
};

export function notifyLine(payload: NotifyLinePayload): void {
  try {
    void fetch("/api/notify-line", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true, // ส่งต่อได้แม้ลูกค้าปิดแท็บ/เปลี่ยนหน้าทันที
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

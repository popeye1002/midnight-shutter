// LINE Official Account ของ Midnight Shutter — ทุกปุ่มทักแชต/จองคิวบนหน้าแรกชี้มาที่นี่
export const LINE_OA_ID = "@485hgupv";
export const LINE_OA_ADD_URL = `https://line.me/R/ti/p/${encodeURIComponent(LINE_OA_ID)}`;
/** เปิดแชต LINE OA พร้อมพิมพ์ข้อความไว้ให้ (ลูกค้ากดส่งเอง) */
export const lineOaMessageUrl = (text: string) =>
  `https://line.me/R/oaMessage/${encodeURIComponent(LINE_OA_ID)}/?${encodeURIComponent(text)}`;

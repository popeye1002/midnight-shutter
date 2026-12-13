import imageCompression from "browser-image-compression";

// บีบอัด + แปลงเป็น .webp (ด้านยาวสุด 1600px) ฝั่ง client ก่อนอัปโหลด
export async function compressToWebp(file: File, maxSize = 1600): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("not_image");
  return imageCompression(file, {
    maxWidthOrHeight: maxSize,
    fileType: "image/webp",
    initialQuality: 0.82,
    maxSizeMB: 1.5,
    // ไม่ใช้ web worker: ค่าเริ่มต้นของไลบรารีโหลดสคริปต์ worker จาก CDN ภายนอก ซึ่งอาจถูกบล็อก/ช้า
    useWebWorker: false,
  });
}

// Chuyển ảnh trong tin Zalo sang Cloudinary khi người dùng "ok".
import { uploadImageBuffer } from "../utils/cloudinary.js";

// Cloudinary (gói miễn phí) chỉ nhận ảnh tới 10MB
const MAX_BYTES = 10 * 1024 * 1024;
const DOWNLOAD_TIMEOUT = 30000;
// Tải cùng lúc ít ảnh thôi, server Render ít RAM
const BATCH_SIZE = 3;
// Mạng chập chờn thì thử lại, hết số lần này mới tính là ảnh lỗi
const MAX_ATTEMPTS = 3;
const RETRY_DELAY = 500;

async function copyPhoto(url) {
  if (!url.startsWith("https://")) {
    throw new Error("link ảnh không phải https");
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) });
  if (!response.ok) {
    throw new Error("Zalo trả về HTTP " + response.status);
  }
  if (Number(response.headers.get("content-length")) > MAX_BYTES) {
    throw new Error("ảnh quá nặng");
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  return uploadImageBuffer(buffer, response.headers.get("content-type") || "image/jpeg");
}

async function copyPhotoWithRetry(url) {
  for (let attempt = 1; ; attempt = attempt + 1) {
    try {
      return await copyPhoto(url);
    } catch (err) {
      if (attempt === MAX_ATTEMPTS) {
        throw err;
      }
      console.warn("Zalo bot thử lưu ảnh lại, lần " + attempt + " lỗi: " + err.message);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY * attempt));
    }
  }
}

// Trả về Map: link Zalo → link Cloudinary. Ảnh nào lỗi thì không có trong Map.
export async function copyPhotos(urls) {
  const copied = new Map();
  for (let i = 0; i < urls.length; i = i + BATCH_SIZE) {
    const batch = urls.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(batch.map(copyPhotoWithRetry));
    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        copied.set(batch[index], result.value);
      } else {
        console.error("Zalo bot không lưu được ảnh: " + result.reason.message);
      }
    });
  }
  return copied;
}

// Thay link Zalo trong kế hoạch bằng link Cloudinary, bỏ những ảnh không lưu được
export function replacePhotos(plan, photos, copied) {
  const replace = (images) =>
    images
      .filter((url) => !photos.includes(url) || copied.has(url))
      .map((url) => copied.get(url) || url);
  for (const room of plan.creates) {
    if (room.images) {
      room.images = replace(room.images);
    }
  }
  for (const update of plan.updates) {
    if (update.after.images) {
      update.after.images = replace(update.after.images);
    }
  }
}

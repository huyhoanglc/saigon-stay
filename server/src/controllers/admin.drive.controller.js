import mongoose from "mongoose";
import Room from "../models/Room.js";
import Building from "../models/Building.js";
import {
  DriveError,
  listDriveImages,
  listFolderImages,
  downloadDriveImage,
  folderUrl,
} from "../utils/googleDrive.js";
import { getProjectMap, projectKey, findRoomFolder, getDriveRootId } from "../utils/driveIndex.js";
import { uploadImageBuffer } from "../utils/cloudinary.js";

function sendDriveError(res, err) {
  if (err instanceof DriveError) {
    return res.status(err.status).json({ code: err.code, message: err.message });
  }
  if (err.code === "UPLOAD_NOT_CONFIGURED") {
    return res.status(503).json({ code: err.code, message: err.message });
  }
  if (err.code === "UPLOAD_FAILED") {
    console.error(err.message);
    return res.status(502).json({ code: err.code, message: "Không upload được ảnh" });
  }
  throw err;
}

// GET /api/admin/drive/images?link=<link thư mục hoặc ảnh Google Drive>
// Trả về danh sách ảnh (kèm ảnh thu nhỏ) để admin chọn, chưa tải gì về.
export async function listImages(req, res) {
  try {
    const images = await listDriveImages(req.query.link);
    res.json({ images: images });
  } catch (err) {
    return sendDriveError(res, err);
  }
}

// Trả lỗi lấy ảnh của 1 phòng, kèm "reason" (lý do cụ thể) và thông tin để admin tự kiểm tra
// (link trong Excel, thư mục đang dò...). Giao diện dựa vào reason để viết câu dễ hiểu.
//   LINK_FAILED               có link ảnh trong Excel nhưng không mở được (driveCode cho biết vì sao)
//   NO_LINK_NO_PROJECT        không có link, tòa cũng không có mã dự án để tự dò
//   NO_LINK_TREE_FAILED       không có link, dò thư mục gốc HÌNH ẢNH DỰ ÁN thì bị lỗi
//   NO_LINK_PROJECT_NOT_FOUND không có link, không thấy thư mục mã dự án trên Drive
//   NO_LINK_ROOM_NOT_FOUND    không có link, thấy thư mục dự án nhưng không có thư mục con cho phòng
function sendRoomImageError(res, status, code, reason, details) {
  const body = { code: code, reason: reason, message: reason };
  for (const key of Object.keys(details)) {
    body[key] = details[key];
  }
  return res.status(status).json(body);
}

// GET /api/admin/drive/rooms/:id/images
// Tìm thư mục ảnh của phòng: ưu tiên link gắn trong ô "LINK HÌNH ẢNH" của Excel,
// không có link thì dò theo cây Quận / Phường / Mã dự án / Phòng trong thư mục gốc.
export async function listRoomImages(req, res) {
  const id = req.params.id;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ code: "INVALID_ID", message: "ID không hợp lệ" });
  }

  const room = await Room.findById(id).select("building code +imageRef +imageLink");
  if (!room) {
    return res.status(404).json({ code: "ROOM_NOT_FOUND", message: "Không tìm thấy phòng" });
  }

  // 1. Có link thư mục (từ Excel, hoặc file cũ ghi thẳng link vào ô) → mở thẳng link đó
  let link = null;
  if (room.imageLink) {
    link = room.imageLink;
  } else if (room.imageRef && /^https?:\/\//i.test(room.imageRef)) {
    link = room.imageRef;
  }

  if (link) {
    try {
      const images = await listDriveImages(link);
      return res.json({ images: images, folder: { path: null, url: link }, source: "link" });
    } catch (err) {
      if (!(err instanceof DriveError)) {
        throw err;
      }
      return sendRoomImageError(res, err.status, err.code, "LINK_FAILED", {
        driveCode: err.code,
        link: link,
      });
    }
  }

  // 2. Không có link → dò theo mã dự án của tòa
  const building = await Building.findById(room.building).select("projectCode");
  if (!building || !building.projectCode) {
    return sendRoomImageError(res, 404, "DRIVE_FOLDER_NOT_FOUND", "NO_LINK_NO_PROJECT", {});
  }

  let projects;
  try {
    projects = await getProjectMap([building.projectCode], false);
  } catch (err) {
    if (!(err instanceof DriveError)) {
      throw err;
    }
    let rootUrl = null;
    const rootId = getDriveRootId();
    if (rootId) {
      rootUrl = folderUrl(rootId);
    }
    return sendRoomImageError(res, err.status, err.code, "NO_LINK_TREE_FAILED", {
      driveCode: err.code,
      link: rootUrl,
      projectCode: building.projectCode,
    });
  }

  const project = projects.get(projectKey(building.projectCode));
  if (!project) {
    return sendRoomImageError(res, 404, "DRIVE_FOLDER_NOT_FOUND", "NO_LINK_PROJECT_NOT_FOUND", {
      projectCode: building.projectCode,
    });
  }

  const roomFolder = findRoomFolder(project.rooms, room.code, room.imageRef);
  if (!roomFolder) {
    return sendRoomImageError(res, 404, "DRIVE_FOLDER_NOT_FOUND", "NO_LINK_ROOM_NOT_FOUND", {
      projectCode: building.projectCode,
      roomCode: room.code,
      folderPath: project.path.join(" / "),
      link: folderUrl(project.id),
    });
  }

  try {
    const images = await listFolderImages(roomFolder.id);
    return res.json({
      images: images,
      folder: { path: project.path.concat([roomFolder.name]).join(" / "), url: folderUrl(roomFolder.id) },
      source: "tree",
    });
  } catch (err) {
    return sendDriveError(res, err);
  }
}

// POST /api/admin/drive/images/:id/import
// Tải 1 ảnh từ Drive rồi đưa lên Cloudinary, trả về link ảnh để gắn vào form.
// Mỗi request 1 ảnh để không bị quá thời gian chờ khi thư mục có nhiều ảnh.
export async function importImage(req, res) {
  try {
    const file = await downloadDriveImage(req.params.id);
    const url = await uploadImageBuffer(file.buffer, file.mimeType);
    res.json({ url: url });
  } catch (err) {
    return sendDriveError(res, err);
  }
}

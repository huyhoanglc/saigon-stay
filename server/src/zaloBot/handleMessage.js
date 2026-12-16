// Xử lý từng tin gửi cho bot Zalo: gom tin, đọc, hỏi lại, rồi ghi khi được "ok".
import Building from "../models/Building.js";
import Room from "../models/Room.js";
import ZaloBotChat from "../models/ZaloBotChat.js";
import ZaloBotProposal from "../models/ZaloBotProposal.js";
import { toKey } from "../import/roHang.js";
import { buildingLogLabel } from "../utils/activityLog.js";
import { splitListings, parseListing, readLayouts } from "./parseMessage.js";
import { findBuildings, readNewAddress } from "./findAddress.js";
import { buildPlan, isEmptyPlan } from "./buildPlan.js";
import { describeLinks, describeMissingLayout, describePlan, describeUndo } from "./describePlan.js";
import { applyProposal, undoProposal } from "./applyPlan.js";
import { isAllowedSender, sendBotMessage } from "./api.js";

const MAX_SEEN_IDS = 200;
const MAX_LINES = 300;

const HELP = [
  "📖 Hướng dẫn",
  "",
  "1. Chuyển tiếp tin và ảnh của 1 căn",
  "2. Gửi === hoặc xong",
  "3. Xem form rồi trả lời",
  "",
  "✅ Cập nhật: ghi lên web",
  "❌ Từ chối: không ghi gì",
  "↩️ Hoàn tác: trả lại như trước lần ghi gần nhất",
  "",
  "Nhiều căn đang chờ thì thêm số để chọn 1 căn, vd: cập nhật 2",
].join("\n");

// Không biết loại phòng: vẫn cho duyệt, phòng chưa có loại thì chưa hiện lên web
const SKIP_LAYOUT = "skip";

const COMMANDS = {
  "cap nhat": "ok",
  ok: "ok",
  oke: "ok",
  okay: "ok",
  "tu choi": "cancel",
  bo: "cancel",
  huy: "cancel",
  "hoan tac": "undo",
  help: "help",
  "huong dan": "help",
};

// Tin là lệnh thì trả { name, number }, không phải thì null
export function readCommand(text) {
  const match = toKey(text.replace(/^[✅❌]\s*/u, "")).match(/^(cap nhat|ok|oke|okay|tu choi|bo|huy|hoan tac|help|huong dan)\s*#?(\d+)?[.!]?$/);
  if (!match) {
    return null;
  }
  let number = null;
  if (match[2]) {
    number = Number(match[2]);
  }
  return { name: COMMANDS[match[1]], number: number };
}

// Tin chỉ có đúng loại phòng ("studio", "1pn") thì là câu trả lời, không phải tin hàng
export function readLayoutAnswer(text) {
  const key = toKey(text);
  if (key === "bo qua") {
    return SKIP_LAYOUT;
  }
  if (!/^(studio|stu|duplex|[1-3]\s*(pn|phong ngu|ngu|br))$/.test(key)) {
    return null;
  }
  return readLayouts(key)[0];
}

async function loadRooms(buildingId) {
  return Room.find({ building: buildingId }).select("+commission").sort({ code: 1 }).lean();
}

// Tìm tòa trong tin. Trả về { building } | { newBuilding, similar } | { reply: lý do không làm được }
async function locateBuilding(text) {
  // Chỉ hơn 1.000 tòa, lấy hết rồi so bằng JS cho dễ hiểu
  const buildings = await Building.find()
    .select("name address.street address.area +address.houseNumber hasElevator fees")
    .lean();
  const found = findBuildings(text, buildings);
  if (found.matches.length === 1) {
    return { building: found.matches[0] };
  }

  const title = "❌ Chưa đọc được tin\n💬 \"" + text.split("\n")[0].slice(0, 60) + "\"\n";
  if (found.matches.length > 1) {
    const list = found.matches.slice(0, 5).map(buildingLogLabel).join("\n• ");
    return { reply: title + "Tin này khớp nhiều tòa:\n• " + list + "\nGhi rõ quận, hoặc tách từng căn bằng === rồi gửi lại." };
  }

  const similar = found.suggestions.map(buildingLogLabel);
  const streets = [...new Set(buildings.map((building) => building.address.street))];
  const address = readNewAddress(text, streets);
  if (address.problem) {
    let reply = "Không đọc được địa chỉ. Cần đủ số nhà + tên đường + quận, vd: 284/6 Lê Văn Sỹ Q3";
    if (address.problem === "area") {
      reply = "Tòa này chưa có trên web, muốn tạo mới thì phải ghi quận sau tên đường, vd: 284/6 Lê Văn Sỹ Q3";
    }
    if (similar.length > 0) {
      reply = reply + "\nGần giống đang có:\n• " + similar.join("\n• ");
    }
    return { reply: title + reply + "\nSửa rồi gửi lại cả căn giúp tao." };
  }
  return { newBuilding: address, similar: similar };
}

function needsLayout(proposal) {
  return JSON.parse(proposal.plan).needLayout;
}

// Câu nhắn cho 1 đề xuất: còn thiếu loại phòng thì hỏi, đủ rồi thì hiện form để duyệt
async function describeProposal(proposal, address, plan, rooms) {
  if (plan.needLayout) {
    return describeMissingLayout(proposal.address);
  }
  const others = await ZaloBotProposal.find({
    chatId: proposal.chatId,
    state: "pending",
    number: { $ne: proposal.number },
  }).sort({ number: 1 });
  const waiting = others.filter((item) => !needsLayout(item));
  let note = "";
  if (waiting.length > 0) {
    const list = waiting.map((item) => "#" + item.number + " " + item.address).join("; ");
    note =
      "Còn căn khác đang chờ: " + list + ". Nhắn \"cập nhật\" là ghi hết, \"cập nhật " + proposal.number + "\" là chỉ ghi căn này";
  }
  return describePlan(address, plan, rooms, Boolean(proposal.newBuilding), proposal.similar, note);
}

// Đọc 1 căn, lưu đề xuất. Trả về câu nhắn lại
async function proposeListing(chatId, text, photos) {
  const located = await locateBuilding(text);
  if (located.reply) {
    return located.reply;
  }

  const isNew = Boolean(located.newBuilding);
  let building = {};
  let rooms = [];
  let address;
  if (isNew) {
    address = buildingLogLabel({ address: located.newBuilding });
  } else {
    building = located.building;
    rooms = await loadRooms(building._id);
    address = buildingLogLabel(building);
  }

  const plan = buildPlan(parseListing(text, new Date()), building, rooms, "", photos);
  if (plan.error) {
    return "❌ Chưa đọc được tin\n📍 " + address + "\nLý do: " + plan.error;
  }
  if (isEmptyPlan(plan) && !plan.needLayout) {
    return ["✅ Trên web đã đúng như tin, không cần sửa", "📍 " + address, ...plan.notes.map((note) => "⚠️ " + note)].join("\n");
  }

  const chat = await ZaloBotChat.findOneAndUpdate(
    { chatId: chatId },
    { $inc: { lastNumber: 1 } },
    { returnDocument: "after" },
  );
  const proposal = await ZaloBotProposal.create({
    chatId: chatId,
    number: chat.lastNumber,
    text: text,
    photos: photos,
    building: building._id,
    newBuilding: located.newBuilding,
    similar: located.similar,
    address: address,
    plan: JSON.stringify(plan),
  });
  return describeProposal(proposal, located.newBuilding || building.address, plan, rooms);
}

// Trả lời loại phòng cho đề xuất đang chờ gần nhất còn thiếu. Không có thì trả null
async function answerLayout(chatId, layout) {
  const pending = await ZaloBotProposal.find({ chatId: chatId, state: "pending" }).sort({ number: -1 });
  const proposal = pending.find(needsLayout);
  if (!proposal) {
    return null;
  }

  const isNew = Boolean(proposal.newBuilding);
  let building = {};
  let rooms = [];
  if (!isNew) {
    building = await Building.findById(proposal.building)
      .select("address.street address.area +address.houseNumber hasElevator fees")
      .lean();
    if (!building) {
      proposal.state = "cancelled";
      await proposal.save();
      return "❌ Dự án không còn trên web\n📍 " + proposal.address;
    }
    rooms = await loadRooms(proposal.building);
  }
  let plan = JSON.parse(proposal.plan);
  if (layout === SKIP_LAYOUT) {
    plan.needLayout = false;
  } else {
    plan = buildPlan(parseListing(proposal.text, new Date()), building, rooms, layout, proposal.photos);
  }
  if (plan.error) {
    return "❌ Chưa đọc được tin\n📍 " + proposal.address + "\nLý do: " + plan.error;
  }
  proposal.plan = JSON.stringify(plan);
  if (isEmptyPlan(plan)) {
    proposal.state = "cancelled";
    await proposal.save();
    return "✅ Không còn gì để sửa\n📍 " + proposal.address;
  }
  await proposal.save();
  return describeProposal(proposal, proposal.newBuilding || building.address, plan, rooms);
}

async function runUndo(req, filter) {
  const proposal = await ZaloBotProposal.findOne({ ...filter, state: "applied" }).sort({ number: -1 });
  if (!proposal) {
    return "Không có gì để hoàn tác.";
  }
  const problem = await undoProposal(req, proposal);
  if (problem !== "") {
    return "❌ Chưa hoàn tác được\n📍 " + proposal.address + "\nLý do: " + problem;
  }
  // Tòa do bot tạo có thể vẫn còn (có phòng khác, admin đã sửa) nên phải xem lại trên web
  const isOnWeb = Boolean(await Building.exists({ _id: proposal.building }));
  return describeUndo(proposal.address, JSON.parse(proposal.plan), isOnWeb);
}

async function runCancel(chatId, filter, number) {
  const result = await ZaloBotProposal.updateMany({ ...filter, state: "pending" }, { $set: { state: "cancelled" } });
  if (number !== null) {
    if (result.modifiedCount === 0) {
      return "Không có căn #" + number + " đang chờ.";
    }
    return "❌ Đã từ chối căn #" + number + ", không ghi gì lên web";
  }
  await ZaloBotChat.updateOne({ chatId: chatId }, { $set: { lines: [], photos: [] } });
  return "❌ Đã từ chối, không ghi gì lên web";
}

async function runOk(req, filter) {
  const proposals = await ZaloBotProposal.find({ ...filter, state: "pending" }).sort({ number: 1 });
  if (proposals.length === 0) {
    return "Không có căn nào đang chờ. Gửi tin xong nhớ gửi === hoặc xong để tao đọc.";
  }
  const applied = [];
  const lines = [];
  for (const proposal of proposals) {
    // Chưa trả lời loại phòng thì người dùng chưa được xem form, không ghi
    if (needsLayout(proposal)) {
      lines.push("", "❗ Chưa ghi vì thiếu loại phòng", "📍 " + proposal.address);
      lines.push("Trả lời: Studio/ Duplex/ 1PN/ 2PN (không biết thì nhắn: bỏ qua)");
      continue;
    }
    const { problem, failedPhotos } = await applyProposal(req, proposal);
    if (problem === "") {
      applied.push({ proposal: proposal, failedPhotos: failedPhotos });
    } else {
      // Đề xuất đã cũ thì bỏ luôn, để lần "ok" sau không vướng lại
      proposal.state = "cancelled";
      await proposal.save();
      lines.push("", "❌ Chưa cập nhật được", "📍 " + proposal.address, "Lý do: " + problem);
    }
  }
  return [...(await describeApplied(applied)), ...lines].join("\n").trim();
}

// Ghi nhiều căn 1 lần thì hiện số, để hoàn tác được từng căn ("hoàn tác 2")
async function describeApplied(applied) {
  if (applied.length === 0) {
    return [];
  }
  // Tin Zalo tối đa 2000 ký tự nên ghi nhiều căn thì mỗi căn 1 link thôi
  const maxLinks = applied.length > 1 ? 1 : 3;
  const lines = ["✅ Đã cập nhật lên web"];
  for (const item of applied) {
    const proposal = item.proposal;
    let address = proposal.address;
    if (applied.length > 1) {
      address = "#" + proposal.number + " " + address;
    }
    lines.push("📍 " + address);
    if (item.failedPhotos > 0) {
      lines.push("⚠️ " + item.failedPhotos + " ảnh không lưu được, mày thêm trên trang admin");
    }
    const updatedIds = JSON.parse(proposal.plan).updates.map((update) => update.roomId);
    const rooms = await Room.find({ _id: { $in: [...proposal.createdRooms, ...updatedIds] } })
      .select("code status")
      .sort({ code: 1 })
      .lean();
    lines.push(...describeLinks(rooms, proposal.building, maxLinks));
  }
  lines.push("", "Sai thì nhắn: Hoàn tác");
  return lines;
}

async function runCommand(req, chatId, command) {
  const filter = { chatId: chatId };
  if (command.number !== null) {
    filter.number = command.number;
  }
  if (command.name === "ok") {
    return runOk(req, filter);
  }
  if (command.name === "cancel") {
    return runCancel(chatId, filter, command.number);
  }
  if (command.name === "undo") {
    return runUndo(req, filter);
  }
  return HELP;
}

async function processMessage(message) {
  const chatId = String(message.chat.id);

  // Ghi nhận id tin trước. Tin đã gặp rồi (Zalo gửi lại) thì bỏ qua
  await ZaloBotChat.updateOne({ chatId: chatId }, { $setOnInsert: { chatId: chatId } }, { upsert: true });
  const fresh = await ZaloBotChat.updateOne(
    { chatId: chatId, seenIds: { $ne: message.message_id } },
    { $push: { seenIds: { $each: [message.message_id], $slice: -MAX_SEEN_IDS } } },
  );
  if (fresh.modifiedCount === 0) {
    return;
  }

  // Ảnh: giữ link lại, gắn vào căn đang gom khi gặp "==="
  if (message.photo_url) {
    await ZaloBotChat.updateOne({ chatId: chatId }, { $addToSet: { photos: message.photo_url } });
  }
  const text = (message.text || message.caption || "").trim();
  if (text === "") {
    return;
  }

  // Nhật ký thao tác ghi tên người gửi trên Zalo
  const req = { user: { name: "Zalo bot · " + (message.from.display_name || message.from.id) } };

  const command = readCommand(text);
  if (command) {
    await sendBotMessage(chatId, await runCommand(req, chatId, command));
    return;
  }

  const chat = await ZaloBotChat.findOne({ chatId: chatId });
  // Đang gom dở 1 căn thì "studio" là một phần của tin đó, không phải câu trả lời
  const layout = readLayoutAnswer(text);
  if (layout !== null && chat.lines.length === 0) {
    const reply = await answerLayout(chatId, layout);
    if (reply !== null) {
      await sendBotMessage(chatId, reply);
      // Còn căn khác thiếu loại phòng thì hỏi tiếp (câu trả lời luôn tính cho căn hỏi sau cùng)
      const pending = await ZaloBotProposal.find({ chatId: chatId, state: "pending" }).sort({ number: -1 });
      const next = pending.find(needsLayout);
      if (next) {
        await sendBotMessage(chatId, describeMissingLayout(next.address));
      }
      return;
    }
  }

  const split = splitListings([...chat.lines, text].join("\n"));
  let lines = [];
  if (split.rest !== "") {
    lines = split.rest.split("\n").slice(-MAX_LINES);
  }
  if (split.done.length === 0) {
    await ZaloBotChat.updateOne({ chatId: chatId }, { $set: { lines: lines } });
    return;
  }

  await ZaloBotChat.updateOne({ chatId: chatId }, { $set: { lines: lines, photos: [] } });
  // 2 dấu ngăn liền nhau thì ở giữa trống, bỏ qua
  const listings = split.done.filter((listing) => listing !== "");
  if (listings.length === 0) {
    await sendBotMessage(chatId, "Chưa có tin nào để đọc. Ảnh phải gửi cùng tin chữ của căn đó, trước dấu ===.\n" + HELP);
    return;
  }
  // 1 tin chứa nhiều căn thì không biết ảnh của căn nào, không đoán
  let photos = chat.photos;
  if (listings.length > 1) {
    photos = [];
  }
  for (const listing of listings) {
    let reply = await proposeListing(chatId, listing, photos);
    if (photos.length > 0 && reply.startsWith("❌")) {
      reply = reply + "\n📷 Nhớ gửi lại cả " + photos.length + " ảnh.";
    }
    await sendBotMessage(chatId, reply);
  }
  if (listings.length > 1 && chat.photos.length > 0) {
    await sendBotMessage(
      chatId,
      "📷 Có " + chat.photos.length + " ảnh nhưng tin có nhiều căn nên tao không biết ảnh của căn nào. Muốn lưu ảnh thì gửi từng căn một.",
    );
  }
}

// Tin chuyển tiếp tới gần như cùng lúc: xếp hàng xử lý lần lượt cho từng khung chat,
// không thì 2 tin cùng đọc rồi cùng ghi "tin đang gom" sẽ mất 1 tin.
const queues = new Map();

// event: { event_name, message } của Zalo (webhook và getUpdates cùng dạng)
export async function handleZaloEvent(event) {
  const message = event?.message;
  if (!message?.chat?.id || !message.from?.id || typeof message.message_id !== "string") {
    return;
  }
  // Chỉ nhận chat riêng. Trong nhóm thì ai cũng nhắn được nên không dùng để sửa dữ liệu
  if (message.chat.chat_type !== "PRIVATE") {
    return;
  }
  if (!isAllowedSender(String(message.from.id))) {
    console.warn("Zalo bot: bỏ qua tin từ người chưa được cấp quyền, id " + message.from.id);
    return;
  }

  const chatId = String(message.chat.id);
  const previous = queues.get(chatId) || Promise.resolve();
  const current = previous.then(async () => {
    try {
      await processMessage(message);
    } catch (err) {
      console.error("Zalo bot lỗi:", err);
      await sendBotMessage(chatId, "❌ Bot gặp lỗi. Mày kiểm tra trên trang admin xem đã ghi chưa rồi hẵng gửi lại.");
    }
  });
  queues.set(chatId, current);
  await current;
  if (queues.get(chatId) === current) {
    queues.delete(chatId);
  }
}

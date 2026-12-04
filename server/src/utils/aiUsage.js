import AiUsage from "../models/AiUsage.js";
import { GeminiError, generateJson } from "./gemini.js";

const TIME_ZONE = "Asia/Ho_Chi_Minh";
export const ERROR_KINDS = ["quota", "auth", "location", "other"];

// Ghi 1 lần gọi AI. Không bao giờ ném lỗi: thống kê hỏng cũng không được làm hỏng tìm kiếm / chat.
export async function recordAiUsage(feature, ok, kind, ms) {
  try {
    await AiUsage.create({ feature: feature, ok: ok, kind: kind, ms: ms });
  } catch (err) {
    console.error("Không ghi được thống kê AI: " + err.message);
  }
}

// Gọi generateJson và tự ghi thống kê (thành công / lỗi, thời gian). Lỗi vẫn ném ra cho nơi gọi xử lý.
export async function generateJsonWithUsage(feature, prompt, schema) {
  const start = Date.now();
  try {
    const result = await generateJson(prompt, schema);
    recordAiUsage(feature, true, "", Date.now() - start);
    return result;
  } catch (err) {
    let kind = "other";
    if (err instanceof GeminiError) {
      kind = err.kind;
    }
    recordAiUsage(feature, false, kind, Date.now() - start);
    throw err;
  }
}

// Ngày theo giờ Việt Nam dạng "2026-12-04"
export function dateKey(date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(date);
}

// n ngày gần nhất tính tới hôm nay (cũ → mới)
export function lastDays(now, n) {
  const days = [];
  for (let i = n - 1; i >= 0; i--) {
    days.push(dateKey(new Date(now.getTime() - i * 24 * 60 * 60 * 1000)));
  }
  return days;
}

function emptyCounts() {
  return { ok: 0, error: 0 };
}

// rows: kết quả aggregate [{ _id: { date, feature, ok, kind }, count, totalMs }]
// Trả { today: { search, chat }, days: [{ date, search, chat, errors }], errorsByKind, avgMs }
export function summarizeUsage(rows, days) {
  const today = days[days.length - 1];
  const summary = {
    today: { search: emptyCounts(), chat: emptyCounts() },
    days: [],
    errorsByKind: { quota: 0, auth: 0, location: 0, other: 0 },
    avgMs: 0,
  };

  const byDay = {};
  for (const date of days) {
    byDay[date] = { date: date, search: 0, chat: 0, errors: 0 };
  }

  let okCalls = 0;
  let okMs = 0;
  for (const row of rows) {
    const key = row._id;
    // Nút "Thử kết nối" không tính vào lượt dùng của khách / nhân viên
    if (key.feature !== "search" && key.feature !== "chat") {
      continue;
    }
    if (byDay[key.date]) {
      byDay[key.date][key.feature] = byDay[key.date][key.feature] + row.count;
      if (!key.ok) {
        byDay[key.date].errors = byDay[key.date].errors + row.count;
      }
    }
    if (key.date === today) {
      if (key.ok) {
        summary.today[key.feature].ok = summary.today[key.feature].ok + row.count;
      } else {
        summary.today[key.feature].error = summary.today[key.feature].error + row.count;
      }
    }
    if (!key.ok) {
      let kind = "other";
      if (ERROR_KINDS.includes(key.kind)) {
        kind = key.kind;
      }
      summary.errorsByKind[kind] = summary.errorsByKind[kind] + row.count;
    } else {
      okCalls = okCalls + row.count;
      okMs = okMs + row.totalMs;
    }
  }

  for (const date of days) {
    summary.days.push(byDay[date]);
  }
  if (okCalls > 0) {
    summary.avgMs = Math.round(okMs / okCalls);
  }
  return summary;
}

// Đếm lượt gọi AI trong 7 ngày gần nhất (theo giờ Việt Nam)
export async function loadUsageSummary(now) {
  const days = lastDays(now, 7);
  const since = new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000);
  const rows = await AiUsage.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: TIME_ZONE } },
          feature: "$feature",
          ok: "$ok",
          kind: "$kind",
        },
        count: { $sum: 1 },
        totalMs: { $sum: "$ms" },
      },
    },
  ]);
  return summarizeUsage(rows, days);
}

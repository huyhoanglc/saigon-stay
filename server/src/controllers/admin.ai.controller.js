import AlertState from "../models/AlertState.js";
import { GeminiError, generateJson, getGeminiModel, isGeminiConfigured } from "../utils/gemini.js";
import { isMailConfigured } from "../utils/mailer.js";
import { getAiSettings, updateAiSettings } from "../utils/aiSettings.js";
import { loadUsageSummary, recordAiUsage } from "../utils/aiUsage.js";
import { diffChanges, logActivity } from "../utils/activityLog.js";

// Tab "Quản lý AI" của web admin (chỉ admin, xem routes/admin.routes.js).
// Không bao giờ trả key / mật khẩu proxy / email nhận cảnh báo: chỉ cho biết đã đặt hay chưa.

function readStatus() {
  return {
    configured: isGeminiConfigured(),
    model: getGeminiModel(),
    viaProxy: Boolean(process.env.GEMINI_PROXY_URL),
    proxySecretSet: Boolean(process.env.GEMINI_PROXY_SECRET),
    alertEmailSet: Boolean(process.env.AI_ALERT_EMAIL),
    mailConfigured: isMailConfigured(),
  };
}

// GET /api/admin/ai → { status, settings, usage, alerts: [{ kind, lastSentAt }] }
export async function getAiOverview(req, res) {
  const settings = await getAiSettings();
  const usage = await loadUsageSummary(new Date());

  const alertDocs = await AlertState.find({ key: /^gemini_/ }).sort({ lastSentAt: -1 }).lean();
  const alerts = [];
  for (const doc of alertDocs) {
    alerts.push({ kind: doc.key.replace("gemini_", ""), lastSentAt: doc.lastSentAt });
  }

  res.json({ status: readStatus(), settings: settings, usage: usage, alerts: alerts });
}

// POST /api/admin/ai/test → gọi Gemini 1 câu rất nhỏ để biết kết nối có ổn không.
// Trả { ok, ms, model, kind? }. Lỗi không gửi email cảnh báo (admin đang xem kết quả trực tiếp).
export async function testAi(req, res) {
  const model = getGeminiModel();
  if (!isGeminiConfigured()) {
    return res.json({ ok: false, kind: "not_configured", ms: 0, model: model });
  }

  const start = Date.now();
  try {
    await generateJson('Trả về đúng JSON {"ok": true}.', {
      type: "object",
      properties: { ok: { type: "boolean" } },
      required: ["ok"],
    });
    const ms = Date.now() - start;
    recordAiUsage("test", true, "", ms);
    res.json({ ok: true, ms: ms, model: model });
  } catch (err) {
    const ms = Date.now() - start;
    let kind = "other";
    if (err instanceof GeminiError) {
      kind = err.kind;
    } else {
      console.error("Thử kết nối AI lỗi:", err);
    }
    recordAiUsage("test", false, kind, ms);
    res.json({ ok: false, kind: kind, ms: ms, model: model });
  }
}

// PATCH /api/admin/ai/settings  body: { searchEnabled?, chatEnabled? } (boolean)
export async function patchAiSettings(req, res) {
  const patch = {};
  for (const field of ["searchEnabled", "chatEnabled"]) {
    if (req.body && req.body[field] !== undefined) {
      if (typeof req.body[field] !== "boolean") {
        return res.status(400).json({ code: "AI_SETTINGS_INVALID", message: "Cài đặt AI không hợp lệ" });
      }
      patch[field] = req.body[field];
    }
  }
  if (Object.keys(patch).length === 0) {
    return res.status(400).json({ code: "AI_SETTINGS_INVALID", message: "Cài đặt AI không hợp lệ" });
  }

  const before = await getAiSettings();
  const after = await updateAiSettings(patch);

  const changes = diffChanges(before, after);
  if (changes.length > 0) {
    await logActivity(req, { action: "update", target: "ai", label: "Cài đặt AI", changes: changes });
  }
  res.json({ settings: after });
}

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const DEFAULT_MODEL = "gemini-helium";
const FALLBACK_MODEL = "gemini-3.5-flash-lite";
const MAX_NEW_PER_MINUTE = 8;
const MAX_NEW_PER_DAY = 30;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

interface UserQuota {
  minuteStart: number;
  minuteCount: number;
  dayStart: number;
  dayCount: number;
}

const quotas = new Map<string, UserQuota>();

function checkQuota(userId: string): boolean {
  const now = Date.now();
  if (quotas.size > 2000) {
    for (const [k, v] of quotas) {
      if (now - v.dayStart > DAY_MS) quotas.delete(k);
    }
  }
  const cur = quotas.get(userId);
  if (!cur) {
    quotas.set(userId, { minuteStart: now, minuteCount: 1, dayStart: now, dayCount: 1 });
    return true;
  }
  if (now - cur.minuteStart >= MINUTE_MS) {
    cur.minuteStart = now;
    cur.minuteCount = 0;
  }
  if (now - cur.dayStart >= DAY_MS) {
    cur.dayStart = now;
    cur.dayCount = 0;
  }
  if (cur.minuteCount >= MAX_NEW_PER_MINUTE || cur.dayCount >= MAX_NEW_PER_DAY) {
    return false;
  }
  cur.minuteCount += 1;
  cur.dayCount += 1;
  return true;
}

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getServiceKey(): string {
  const secretKeysRaw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretKeysRaw) {
    try {
      const parsed = JSON.parse(secretKeysRaw);
      if (Array.isArray(parsed) && typeof parsed[0] === "string" && parsed[0]) return parsed[0];
    } catch {
      const first = secretKeysRaw.split(",")[0]?.trim();
      if (first) return first;
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

const EXPLANATION_SCHEMA = {
  type: "object",
  properties: {
    questionSummary: { type: "string", description: "Tóm tắt ngắn nội dung câu hỏi tiếng Anh (1-2 câu)." },
    translationVi: { type: "string", description: "Dịch tiếng Việt rõ ràng câu hỏi / đoạn trích liên quan và 4 phương án A, B, C, D." },
    correctAnswer: { type: "string", description: "Chữ cái đáp án đúng: A, B, C hoặc D." },
    correctReason: { type: "string", description: "Giải thích chi tiết vì sao đáp án đúng (dẫn chứng cụ thể / cấu trúc ngữ pháp / paraphrase)." },
    wrongReasons: {
      type: "object",
      properties: {
        A: { type: "string" },
        B: { type: "string" },
        C: { type: "string" },
        D: { type: "string" },
      },
      required: ["A", "B", "C", "D"],
    },
    grammarTip: { type: "string", description: "Mẹo ăn điểm nhanh Part 1-7, cấu trúc ngữ pháp hoặc cặp paraphrase cần nhớ." },
    vocab: {
      type: "array",
      description: "3 đến 5 từ vựng hoặc cụm từ TOEIC quan trọng nhất trong câu để lưu vào Flashcards.",
      items: {
        type: "object",
        properties: {
          word: { type: "string" },
          ipa: { type: "string" },
          pos: { type: "string" },
          meaning: { type: "string" },
          example: { type: "string" },
          exampleVi: { type: "string" },
        },
        required: ["word", "ipa", "pos", "meaning", "example", "exampleVi"],
      },
    },
  },
  required: ["questionSummary", "translationVi", "correctAnswer", "correctReason", "wrongReasons", "grammarTip", "vocab"],
};

function extractTextFromInteraction(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const p = payload as { output_text?: unknown; steps?: unknown; outputs?: unknown };
  if (typeof p.output_text === "string" && p.output_text.trim()) return p.output_text.trim();

  if (Array.isArray(p.steps)) {
    const parts: string[] = [];
    for (const step of p.steps) {
      if (!step || typeof step !== "object") continue;
      const s = step as { type?: string; content?: unknown };
      if (s.type !== "model_output" || !Array.isArray(s.content)) continue;
      for (const item of s.content) {
        if (item && typeof item === "object" && (item as { type?: string }).type === "text") {
          const t = (item as { text?: unknown }).text;
          if (typeof t === "string") parts.push(t);
        }
      }
    }
    if (parts.length) return parts.join("").trim();
  }

  if (Array.isArray(p.outputs)) {
    const parts: string[] = [];
    for (const out of p.outputs) {
      if (out && typeof out === "object" && (out as { type?: string }).type === "text") {
        const t = (out as { text?: unknown }).text;
        if (typeof t === "string") parts.push(t);
      }
    }
    if (parts.length) return parts.join("").trim();
  }
  return "";
}

async function callGeminiExplain(
  geminiApiKey: string,
  model: string,
  systemInstruction: string,
  inputContent: Array<Record<string, unknown>>
): Promise<{ ok: true; text: string; model: string } | { ok: false; status: number; errText: string }> {
  const res = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": geminiApiKey,
    },
    body: JSON.stringify({
      model,
      store: false,
      system_instruction: systemInstruction,
      input: inputContent,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: EXPLANATION_SCHEMA,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return { ok: false, status: res.status, errText: errText.slice(0, 400) };
  }
  const json = await res.json();
  const text = extractTextFromInteraction(json);
  if (!text) return { ok: false, status: 502, errText: "Empty Gemini response" };
  return { ok: true, text, model };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = getServiceKey();
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ ok: false, error: "Thiếu cấu hình Supabase server." }, 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return jsonResponse({ ok: false, error: "Vui lòng đăng nhập Cloud để dùng Trợ lý AI." }, 401);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData?.user) {
    return jsonResponse({ ok: false, error: "Phiên đăng nhập không hợp lệ." }, 401);
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("is_active, approval_status, role")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active || profile.approval_status !== "approved") {
    return jsonResponse({ ok: false, error: "Tài khoản chưa được Admin duyệt kích hoạt." }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: "JSON body không hợp lệ." }, 400);
  }

  const testNum = Number(body.testNum) || 0;
  const questionNum = Number(body.questionNum) || 0;
  const answerKey = typeof body.answerKey === "string" ? body.answerKey.trim().toUpperCase().slice(0, 1) : "";
  const userAnswer = typeof body.userAnswer === "string" ? body.userAnswer.trim().toUpperCase().slice(0, 1) : "";
  const questionText = typeof body.questionText === "string" ? body.questionText.trim().slice(0, 6000) : "";
  const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
  const imageMimeType = typeof body.imageMimeType === "string" && imageBase64 ? body.imageMimeType.trim() : "image/jpeg";
  const isStaff = profile.role === "admin" || profile.role === "teacher";
  const forceRefresh = Boolean(body.forceRefresh) && isStaff;

  const canUseCache = testNum >= 1 && testNum <= 20 && questionNum >= 1 && questionNum <= 200;

  // 1) Shared cache lookup (free & instant for all approved students!)
  if (canUseCache && !forceRefresh) {
    const { data: cached } = await supabaseAdmin
      .from("toeic_ai_explanations")
      .select("explanation, model, answer_key, updated_at")
      .eq("test_num", testNum)
      .eq("question_num", questionNum)
      .maybeSingle();

    if (cached && cached.explanation) {
      return jsonResponse({
        ok: true,
        cached: true,
        model: cached.model,
        explanation: cached.explanation,
      });
    }
  }

  if (!questionText && !imageBase64) {
    return jsonResponse({
      ok: false,
      error: "Chưa có dữ liệu câu hỏi. Hãy chụp trang PDF đang mở hoặc dán nội dung câu hỏi.",
    }, 400);
  }

  if (imageBase64.length > 3_500_000) {
    return jsonResponse({ ok: false, error: "Ảnh trang PDF quá lớn (>2.5MB), vui lòng thử lại." }, 400);
  }

  const geminiApiKey = (Deno.env.get("GEMINI_API_KEY") ?? "").trim();
  if (!geminiApiKey) {
    return jsonResponse({ ok: false, error: "Chưa cấu hình GEMINI_API_KEY trên Supabase Secrets." }, 500);
  }

  if (!checkQuota(userData.user.id)) {
    return jsonResponse({
      ok: false,
      error: "Bạn đã đạt giới hạn 30 câu AI mới/ngày (các câu đã có cache vẫn xem miễn phí không giới hạn).",
    }, 429);
  }

  const partLabel =
    questionNum >= 1 && questionNum <= 6 ? "Part 1 (Photographs)" :
    questionNum >= 7 && questionNum <= 31 ? "Part 2 (Question-Response)" :
    questionNum >= 32 && questionNum <= 70 ? "Part 3 (Conversations)" :
    questionNum >= 71 && questionNum <= 100 ? "Part 4 (Talks)" :
    questionNum >= 101 && questionNum <= 130 ? "Part 5 (Incomplete Sentences)" :
    questionNum >= 131 && questionNum <= 146 ? "Part 6 (Text Completion)" :
    questionNum >= 147 && questionNum <= 200 ? "Part 7 (Reading Comprehension)" :
    "TOEIC";

  const systemInstruction =
    "Bạn là giáo viên luyện thi TOEIC 990 dày dặn kinh nghiệm cho học viên Việt Nam. " +
    "Hãy phân tích CHÍNH XÁC câu hỏi được yêu cầu từ ảnh trang đề PDF hoặc văn bản đính kèm, giải thích ngắn gọn, dễ hiểu, súc tích bằng tiếng Việt, chỉ rõ dẫn chứng/ngữ pháp/paraphrase, loại trừ từng đáp án nhiễu, và trích 3-5 từ vựng TOEIC đắt giá nhất (đủ phiên âm IPA, từ loại, nghĩa tiếng Việt, câu ví dụ tiếng Anh thực tế công sở + dịch nghĩa) để học viên lưu Flashcard.";

  const promptLines = [
    canUseCache
      ? `Hãy tìm và giải thích ĐÚNG CÂU SỐ ${questionNum} (${partLabel}) trong đề ETS 2022 Test ${testNum}. (Bỏ qua các câu khác trên cùng trang ảnh.)`
      : `Hãy giải thích câu hỏi TOEIC sau đây:`,
  ];
  if (answerKey) {
    promptLines.push(`Đáp án chính thức (Answer Key) là: (${answerKey}). Hãy bám sát đáp án chính thức này để giải thích.`);
  }
  if (userAnswer && answerKey && userAnswer !== answerKey) {
    promptLines.push(`Học viên đã chọn nhầm phương án (${userAnswer}) — hãy phân tích kỹ vì sao (${userAnswer}) là bẫy sai.`);
  }
  if (questionText) {
    promptLines.push(`Nội dung câu hỏi do học viên cung cấp:\n${questionText}`);
  }
  promptLines.push("Trả về đúng JSON theo schema yêu cầu. Với wrongReasons, để chuỗi rỗng \"\" cho chữ cái là đáp án đúng và giải thích ngắn cho các chữ cái sai.");

  const inputContent: Array<Record<string, unknown>> = [];
  if (imageBase64) {
    inputContent.push({
      type: "image",
      mime_type: imageMimeType,
      data: imageBase64,
    });
  }
  inputContent.push({ type: "text", text: promptLines.join("\n\n") });

  const primaryModel = (Deno.env.get("GEMINI_TOEIC_MODEL") ?? DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  let result = await callGeminiExplain(geminiApiKey, primaryModel, systemInstruction, inputContent);
  if (!result.ok && (result.status === 404 || result.status === 429 || result.status >= 500)) {
    result = await callGeminiExplain(geminiApiKey, FALLBACK_MODEL, systemInstruction, inputContent);
  }

  if (!result.ok) {
    console.error("Gemini TOEIC explain failed:", result.status, result.errText);
    const friendly =
      result.status === 429
        ? "Hạn mức Gemini API đang tạm đầy, vui lòng thử lại sau 1 phút."
        : result.status === 401 || result.status === 403
          ? "GEMINI_API_KEY không hợp lệ hoặc chưa được bật quyền."
          : `Không thể gọi AI (HTTP ${result.status}). Vui lòng thử lại.`;
    return jsonResponse({ ok: false, error: friendly }, result.status >= 400 && result.status < 600 ? result.status : 502);
  }

  let parsed: Record<string, unknown>;
  try {
    const cleaned = result.text.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    parsed = JSON.parse(cleaned);
  } catch {
    return jsonResponse({ ok: false, error: "AI trả về định dạng không hợp lệ, vui lòng bấm thử lại." }, 502);
  }

  // 2) Store in shared cache so every other student gets instant 0-token access!
  if (canUseCache) {
    await supabaseAdmin
      .from("toeic_ai_explanations")
      .upsert(
        {
          test_num: testNum,
          question_num: questionNum,
          answer_key: answerKey || String(parsed.correctAnswer || ""),
          explanation: parsed,
          model: result.model,
          created_by: userData.user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "test_num,question_num" }
      );
  }

  return jsonResponse({
    ok: true,
    cached: false,
    model: result.model,
    explanation: parsed,
  });
});

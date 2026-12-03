import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import type { ColorSwatch, PaletteProposal } from '../src/types/index.js';
import {
  enforcePaletteConstraints,
  generateStructuredFallbackResponse,
} from './paletteEngine.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim() || '';
const GEMINI_CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-2.5-flash';
const GEMINI_IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image';

app.use(cors());
app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'COLORVERSE 2.0 Backend Proxy',
    geminiConfigured: Boolean(GEMINI_API_KEY),
    chatModel: GEMINI_CHAT_MODEL,
    imageModel: GEMINI_IMAGE_MODEL,
    timestamp: new Date().toISOString(),
  });
});

interface ChatRequestBody {
  message: string;
  messageId?: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  lockedSwatches?: ColorSwatch[];
  currentPalette?: ColorSwatch[];
  mode?: 'QUEST' | 'STUDIO';
  questContext?: {
    title?: string;
    clientGoal?: string;
    preferredHueDescription?: string;
    targetBlocks?: { label: string; description?: string }[];
  };
  imageDataUrl?: string;
}

app.post('/api/chat', async (req, res) => {
  try {
    const body = req.body as ChatRequestBody;
    const message = (body.message || '').trim();
    if (!message) {
      res.status(400).json({ error: '請輸入設計情境或配色微調需求。' });
      return;
    }

    const messageId = body.messageId || `msg_${Date.now()}`;
    const lockedSwatches = Array.isArray(body.lockedSwatches) ? body.lockedSwatches : [];
    const history = Array.isArray(body.history) ? body.history : [];
    const turnCount = history.filter((h) => h.role === 'user').length;

    if (!GEMINI_API_KEY) {
      const fallback = generateStructuredFallbackResponse(
        {
          message,
          turnCount,
          lockedSwatches,
          currentPalette: body.currentPalette,
          questContext: body.questContext,
        },
        messageId
      );
      res.json({
        ...fallback,
        provider: 'preset-engine',
        notice: '目前使用本機結構化配色引擎（於後端 .env 設定 GEMINI_API_KEY 即可切換至即時 Gemini 多模態模型）。',
      });
      return;
    }

    // Build Gemini structured JSON prompt
    const systemInstruction = `你是 COLORVERSE 2.0（色譜知圖）的專業色彩學習與設計提案顧問。
請嚴格回傳合法 JSON 物件，不可包含 Markdown 標記或額外文字。
規則：
1. 必須回傳 3 組色彩風格方案 (proposals)，每組包含 3 到 5 個色票 (swatches)。
2. 每個色票必須包含 id, name (繁體中文色名), hex (嚴格符合 #RRGGBB 六位大寫 HEX), role ("PRIMARY" | "SECONDARY" | "ACCENT"), targetBlock (對應視覺區塊), reason (簡明設計理由), status (強制為 "PENDING_CONFIRMATION")。
3. 若使用者有鎖定色彩 (lockedSwatches)，必須 100% 精準保留這些鎖定色的 hex、name、targetBlock 與 role，只微調其餘未鎖定色彩。
4. 不可宣稱審美有絕對標準分；理由必須具體連結視覺區塊與主題氛圍。

JSON 格式：
{
  "assistantMessage": "簡短親切的繁體中文建議說明",
  "proposals": [
    {
      "id": "prop_1",
      "name": "方案名稱",
      "mood": "氛圍關鍵字",
      "summary": "一句方案總結",
      "swatches": [
        {
          "id": "sw_1",
          "name": "鼠尾草霧綠",
          "hex": "#8FA38B",
          "role": "PRIMARY",
          "targetBlock": "壁面空間",
          "reason": "呼應植栽自然氣息，營造放鬆感",
          "status": "PENDING_CONFIRMATION"
        }
      ]
    }
  ]
}`;

    const userPromptParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
      {
        text: JSON.stringify(
          {
            mode: body.mode || 'STUDIO',
            questContext: body.questContext || null,
            conversationHistory: history.slice(-10),
            lockedSwatches: lockedSwatches.map((s) => ({
              name: s.name,
              hex: s.hex,
              role: s.role,
              targetBlock: s.targetBlock,
            })),
            currentPalette: (body.currentPalette || []).map((s) => ({
              name: s.name,
              hex: s.hex,
              role: s.role,
              targetBlock: s.targetBlock,
            })),
            latestUserRequest: message,
          },
          null,
          2
        ),
      },
    ];

    if (body.imageDataUrl && body.imageDataUrl.startsWith('data:image/')) {
      const match = body.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        userPromptParts.push({
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        });
      }
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      GEMINI_CHAT_MODEL
    )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: userPromptParts }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      console.error('[Gemini Chat Error]', upstream.status, errText);
      const fallback = generateStructuredFallbackResponse(
        {
          message,
          turnCount,
          lockedSwatches,
          currentPalette: body.currentPalette,
          questContext: body.questContext,
        },
        messageId
      );
      res.json({
        ...fallback,
        provider: 'preset-engine',
        notice: `Gemini API 暫時無法連線（HTTP ${upstream.status}），已自動切換本機結構化配色引擎以確保流程不中斷。`,
      });
      return;
    }

    const data = (await upstream.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawText) as {
      assistantMessage?: string;
      proposals?: PaletteProposal[];
    };

    const proposals = enforcePaletteConstraints(
      parsed.proposals || [],
      lockedSwatches,
      messageId
    );

    res.json({
      assistantMessage:
        parsed.assistantMessage ||
        '已為您產出 3 組結構化配色方案，請確認或微調各區塊的設計理由。',
      proposals,
      provider: 'gemini',
    });
  } catch (error) {
    console.error('[/api/chat] unexpected error:', error);
    res.status(500).json({
      error: '對話配色服務發生錯誤，請稍後再試。',
    });
  }
});

interface ImageEditRequestBody {
  imageDataUrl: string;
  palette: ColorSwatch[];
  themeName?: string;
  instructions?: string;
  maxRetries?: number;
}

function buildSemanticRecolorPrompt(
  palette: ColorSwatch[],
  themeName?: string,
  instructions?: string
): string {
  const mappingLines = palette
    .map(
      (sw) =>
        `- Target semantic region "${sw.targetBlock}" (${sw.role}): recolor naturally to ${sw.name} (${sw.hex})`
    )
    .join('\n');

  return [
    `Perform realistic, automatic semantic photo recoloring for this photograph${themeName ? ` (Theme: ${themeName})` : ''}.`,
    'Apply the following color palette strictly to the corresponding semantic objects/surfaces:',
    mappingLines,
    instructions ? `Additional creative direction: ${instructions}` : '',
    'CRITICAL PRESERVATION RULES:',
    '- Automatically identify semantic boundaries without altering image layout, camera perspective, object geometry, lighting physics, shadows, or surface textures.',
    '- Strictly preserve all non-target details such as human faces, skin tones, printed text, logos, food, and natural reflections without distortion or artifacts.',
    '- Output a photorealistic recolored image matching the exact dimensions and framing of the original.',
  ]
    .filter(Boolean)
    .join('\n');
}

app.post('/api/image-edit', async (req, res) => {
  const startTime = Date.now();
  const body = req.body as ImageEditRequestBody;
  const maxRetries = Math.min(Math.max(Number(body.maxRetries ?? 2), 0), 3);

  if (!body.imageDataUrl || !body.imageDataUrl.startsWith('data:image/')) {
    res.status(400).json({
      success: false,
      errorCode: 'INVALID_IMAGE',
      errorMessage: '請先上傳有效的 JPG、PNG 或 WebP 圖片後再執行語意改色。',
      attempts: 0,
      durationMs: Date.now() - startTime,
    });
    return;
  }

  if (!Array.isArray(body.palette) || body.palette.length === 0) {
    res.status(400).json({
      success: false,
      errorCode: 'EMPTY_PALETTE',
      errorMessage: '請先選擇一組配色方案再執行語意改色。',
      attempts: 0,
      durationMs: Date.now() - startTime,
    });
    return;
  }

  const prompt = buildSemanticRecolorPrompt(body.palette, body.themeName, body.instructions);

  // AGENTS.md Section 5.3:
  // NEVER fake recoloring with frontend Canvas tinting or fixed SVG masks.
  // When GEMINI_API_KEY is not configured, return a clear failure state while retaining the original image safely.
  if (!GEMINI_API_KEY) {
    res.status(503).json({
      success: false,
      errorCode: 'API_KEY_NOT_CONFIGURED',
      errorMessage:
        '後端尚未設定 GEMINI_API_KEY。依系統防偽規範，本平台嚴禁以假濾鏡冒充語意改色；請於後端 .env 填入 GEMINI_API_KEY 後重啟伺服器，即可啟用多模態全自動照片語意改色。原圖與設計狀態已安全保留。',
      attempts: 1,
      durationMs: Date.now() - startTime,
      promptUsed: prompt,
    });
    return;
  }

  const match = body.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    res.status(400).json({
      success: false,
      errorCode: 'MALFORMED_DATA_URL',
      errorMessage: '圖片編碼格式無效，請重新上傳圖片。',
      attempts: 0,
      durationMs: Date.now() - startTime,
    });
    return;
  }

  const [, mimeType, base64Data] = match;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    GEMINI_IMAGE_MODEL
  )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

  let lastError = '未知上游影像服務錯誤';
  let attempts = 0;

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    attempts = attempt;
    try {
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType,
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
          },
        }),
      });

      if (!upstream.ok) {
        const text = await upstream.text();
        lastError = `多模態影像編輯 API 回應 HTTP ${upstream.status}：${text.slice(0, 180)}`;
        if (attempt <= maxRetries) {
          await new Promise((r) => setTimeout(r, 800 * attempt));
          continue;
        }
        break;
      }

      const data = (await upstream.json()) as {
        candidates?: {
          content?: {
            parts?: {
              text?: string;
              inlineData?: { mimeType?: string; data?: string };
            }[];
          };
        }[];
      };

      const parts = data.candidates?.[0]?.content?.parts || [];
      const imagePart = parts.find((p) => p.inlineData?.data);

      if (imagePart?.inlineData?.data) {
        const outMime = imagePart.inlineData.mimeType || 'image/png';
        res.json({
          success: true,
          editedImageDataUrl: `data:${outMime};base64,${imagePart.inlineData.data}`,
          attempts,
          durationMs: Date.now() - startTime,
          promptUsed: prompt,
          modelUsed: GEMINI_IMAGE_MODEL,
        });
        return;
      }

      lastError = '模型未回傳改色影像資料（可能受安全策略或內容限制影響）。';
      if (attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : '網路連線中斷';
      if (attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
  }

  res.status(502).json({
    success: false,
    errorCode: 'IMAGE_EDIT_FAILED',
    errorMessage: `歷經 ${attempts} 次嘗試後改色失敗（${lastError}）。系統已自動保留原圖並記錄失敗狀態。`,
    attempts,
    durationMs: Date.now() - startTime,
    promptUsed: prompt,
  });
});

app.listen(PORT, () => {
  console.log(`[COLORVERSE 2.0 API] Listening on http://localhost:${PORT}`);
  console.log(
    `[COLORVERSE 2.0 API] Gemini API Key: ${GEMINI_API_KEY ? 'CONFIGURED' : 'NOT SET (Preset fallback active for /api/chat)'}`
  );
});

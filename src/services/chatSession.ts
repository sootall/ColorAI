import mockPresets from '@data/mock_presets.json';
import type {
  AppMode,
  ChatMessage,
  ColorSwatch,
  PaletteProposal,
  QuestDefinition,
} from '../types';
import { hexToHsl, isValidHex } from '../utils/wcag';

export interface SendChatParams {
  message: string;
  history: ChatMessage[];
  lockedSwatches: ColorSwatch[];
  currentPalette: ColorSwatch[];
  mode: AppMode;
  quest?: QuestDefinition;
  imageDataUrl?: string;
}

export interface SendChatResponse {
  assistantMessage: string;
  proposals: PaletteProposal[];
  provider: 'gemini' | 'preset-engine';
  notice?: string;
  messageId: string;
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Static-host fallback used only when the Node backend proxy (/api/chat) is unreachable
 * (e.g., on GitHub Pages static preview). Enforces exact same HEX + PENDING_CONFIRMATION + locked swatch rules.
 */
function buildStaticPreviewFallback(
  params: SendChatParams,
  messageId: string
): SendChatResponse {
  const presets = mockPresets as PaletteProposal[];
  const turnCount = params.history.filter((m) => m.role === 'user').length;
  const msg = params.message.toLowerCase();

  const wantsWarmer = /暖|溫潤|木|咖啡|秋|橘|陶|warm|cozy|wood/.test(msg);
  const wantsCooler = /冷|藍|清冷|專業|科技|靜|純淨|cool|blue|clean|tech/.test(msg);
  const wantsSofter = /柔|淡|低飽和|霧|安靜|莫蘭迪|soft|muted|pastel|calm/.test(msg);
  const wantsVivid = /亮|活潑|鮮明|記憶點|社群|吸睛|vivid|bright|vibrant/.test(msg);
  const wantsHighContrast = /對比|文字|清晰|可讀|菜單|標籤|contrast|readab|wcag/.test(msg);

  const dhBase = wantsWarmer ? -14 : wantsCooler ? 18 : 6;
  const dsBase = wantsSofter ? -12 : wantsVivid ? 14 : 0;
  const dlBase = wantsSofter ? 5 : wantsHighContrast ? -4 : 0;
  const drift = ((turnCount % 5) - 2) * 3;

  const variants = [
    { suffix: '平衡協調版', dh: dhBase + drift, ds: dsBase, dl: dlBase },
    { suffix: '柔和低彩版', dh: dhBase + 10 + drift, ds: dsBase - 10, dl: dlBase + 4 },
    { suffix: '焦點對比版', dh: dhBase - 8 + drift, ds: dsBase + 8, dl: dlBase - 3 },
  ];

  const baseSwatches =
    params.currentPalette.length >= 3 && turnCount > 1 ? params.currentPalette : null;

  const proposals: PaletteProposal[] = variants.map((v, idx) => {
    const preset = presets[idx % presets.length];
    const source = baseSwatches ?? preset.swatches;

    const swatches: ColorSwatch[] = source.map((sw, sIdx) => {
      const lockedMatch = params.lockedSwatches.find(
        (l) => l.id === sw.id || l.targetBlock === sw.targetBlock
      );
      if (lockedMatch) {
        return {
          ...lockedMatch,
          locked: true,
          hex: isValidHex(lockedMatch.hex) ? lockedMatch.hex.toUpperCase() : '#8FA38B',
        };
      }
      const { h, s, l } = hexToHsl(sw.hex);
      let nextHex = hslToHex(h + v.dh, s + v.ds, l + v.dl);
      if (wantsHighContrast && sw.role === 'ACCENT') {
        nextHex = hslToHex(h, Math.min(s, 35), 14);
      }
      return {
        ...sw,
        id: `sw_${messageId}_${idx}_${sIdx}`,
        hex: nextHex,
        targetBlock: params.quest?.targetBlocks[sIdx]?.label || sw.targetBlock,
        reason: `${sw.reason}（第 ${turnCount} 輪微調）`,
        status: 'PENDING_CONFIRMATION',
        locked: false,
        sourceMessageId: messageId,
      };
    });

    return {
      id: `prop_${messageId}_${idx}`,
      name: `${baseSwatches ? `修訂提案 ${idx + 1}` : preset.name}（${v.suffix}）`,
      mood: params.quest?.clientGoal || preset.mood,
      summary: `依據「${params.message.slice(0, 26)}」所調整的結構化配色提案。`,
      swatches,
    };
  });

  const lockedNotice =
    params.lockedSwatches.length > 0
      ? `已保留您鎖定的 ${params.lockedSwatches.length} 組色彩，並為未鎖定區塊提供 3 組微調方案。`
      : '已規劃 3 組結構化配色方案，請挑選後於右側確認或改寫選色理由。';

  return {
    assistantMessage: lockedNotice,
    proposals,
    provider: 'preset-engine',
    notice: '目前於 GitHub Pages 靜態展示模式運作（本機結構化配色引擎）；若需即時 Gemini 模型與語意改色，請於本機啟動後端代理伺服器。',
    messageId,
  };
}

export async function sendPaletteChat(params: SendChatParams): Promise<SendChatResponse> {
  const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: params.message,
        messageId,
        history: params.history.map((m) => ({ role: m.role, content: m.content })),
        lockedSwatches: params.lockedSwatches,
        currentPalette: params.currentPalette,
        mode: params.mode,
        questContext: params.quest
          ? {
              title: params.quest.title,
              clientGoal: params.quest.clientGoal,
              preferredHueDescription: params.quest.constraints.preferredHueDescription,
              targetBlocks: params.quest.targetBlocks,
            }
          : undefined,
        imageDataUrl: params.imageDataUrl,
      }),
    });

    if (!response.ok) {
      return buildStaticPreviewFallback(params, messageId);
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return buildStaticPreviewFallback(params, messageId);
    }

    const data = (await response.json()) as {
      assistantMessage: string;
      proposals: PaletteProposal[];
      provider: 'gemini' | 'preset-engine';
      notice?: string;
    };

    const validatedProposals: PaletteProposal[] = (data.proposals || []).map((p) => ({
      ...p,
      swatches: (p.swatches || []).map((sw) => ({
        ...sw,
        hex: isValidHex(sw.hex) ? sw.hex.toUpperCase() : '#8FA38B',
        status: sw.locked && sw.status === 'CONFIRMED' ? 'CONFIRMED' : 'PENDING_CONFIRMATION',
        sourceMessageId: sw.sourceMessageId || messageId,
      })),
    }));

    return {
      assistantMessage: data.assistantMessage,
      proposals: validatedProposals,
      provider: data.provider || 'preset-engine',
      notice: data.notice,
      messageId,
    };
  } catch {
    return buildStaticPreviewFallback(params, messageId);
  }
}

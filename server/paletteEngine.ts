import fs from 'node:fs';
import path from 'node:path';
import type { ColorRole, ColorSwatch, PaletteProposal } from '../src/types/index.js';

export const HEX_REGEX = /^#([A-Fa-f0-9]{6})$/;

export function normalizeHex(hex: string, fallback = '#8FA38B'): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim().toUpperCase();
  if (HEX_REGEX.test(trimmed)) return trimmed;
  if (/^#([A-Fa-f0-9]{3})$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToHsl(hex: string): [number, number, number] {
  const clean = normalizeHex(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s * 100, l * 100];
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

function shiftHex(hex: string, dh: number, ds: number, dl: number): string {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h + dh, s + ds, l + dl);
}

function loadPresets(): PaletteProposal[] {
  const filePath = path.resolve(process.cwd(), 'data', 'mock_presets.json');
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as PaletteProposal[];
}

export interface ChatEngineInput {
  message: string;
  turnCount: number;
  lockedSwatches: ColorSwatch[];
  currentPalette?: ColorSwatch[];
  questContext?: {
    title?: string;
    clientGoal?: string;
    preferredHueDescription?: string;
    targetBlocks?: { label: string }[];
  };
}

/**
 * Validates and enforces AGENTS.md constraints on any AI or preset palette output:
 * 1. Valid 6-digit HEX format
 * 2. Every AI reason defaults to PENDING_CONFIRMATION (unless already locked & confirmed)
 * 3. Preserves locked swatches verbatim across refinement rounds
 */
export function enforcePaletteConstraints(
  proposals: PaletteProposal[],
  lockedSwatches: ColorSwatch[],
  messageId: string
): PaletteProposal[] {
  const validRoles: ColorRole[] = ['PRIMARY', 'SECONDARY', 'ACCENT'];

  return proposals.slice(0, 3).map((proposal, pIdx) => {
    const sanitizedSwatches: ColorSwatch[] = (proposal.swatches || [])
      .slice(0, 5)
      .map((sw, sIdx) => {
        const role: ColorRole = validRoles.includes(sw.role)
          ? sw.role
          : sIdx === 0
            ? 'PRIMARY'
            : sIdx === (proposal.swatches.length - 1)
              ? 'ACCENT'
              : 'SECONDARY';
        return {
          id: sw.id || `sw_${messageId}_${pIdx}_${sIdx}`,
          name: sw.name || `設計色票 ${sIdx + 1}`,
          hex: normalizeHex(sw.hex),
          role,
          targetBlock: sw.targetBlock || (role === 'PRIMARY' ? '主視覺區塊' : role === 'ACCENT' ? '文字與重點點綴' : '輔助背景區塊'),
          reason: sw.reason || '呼應整體主題氛圍與視覺層級需求',
          // AGENTS.md Section 5.2: AI proposed reasons MUST default to PENDING_CONFIRMATION
          status: 'PENDING_CONFIRMATION',
          locked: false,
          sourceMessageId: messageId,
        };
      });

    // Ensure at least 3 swatches with PRIMARY, SECONDARY, ACCENT
    while (sanitizedSwatches.length < 3) {
      const idx = sanitizedSwatches.length;
      sanitizedSwatches.push({
        id: `sw_${messageId}_${pIdx}_pad_${idx}`,
        name: idx === 1 ? '柔白留白' : '深墨文字',
        hex: idx === 1 ? '#F2EFE9' : '#262422',
        role: idx === 1 ? 'SECONDARY' : 'ACCENT',
        targetBlock: idx === 1 ? '背景留白區' : '文字與重點標籤',
        reason: '補充色彩層次並確保畫面可讀性',
        status: 'PENDING_CONFIRMATION',
        locked: false,
        sourceMessageId: messageId,
      });
    }

    // Re-inject locked swatches verbatim so 5+ refinement turns strictly preserve them
    for (const locked of lockedSwatches) {
      const matchIdx = sanitizedSwatches.findIndex(
        (s) => s.targetBlock === locked.targetBlock || s.role === locked.role
      );
      const preserved: ColorSwatch = {
        ...locked,
        hex: normalizeHex(locked.hex),
        locked: true,
        status: locked.status === 'CONFIRMED' ? 'CONFIRMED' : 'PENDING_CONFIRMATION',
      };
      if (matchIdx >= 0) {
        sanitizedSwatches[matchIdx] = preserved;
      } else if (sanitizedSwatches.length < 5) {
        sanitizedSwatches.push(preserved);
      } else {
        sanitizedSwatches[0] = preserved;
      }
    }

    return {
      id: proposal.id || `prop_${messageId}_${pIdx}`,
      name: proposal.name || `配色提案 ${pIdx + 1}`,
      mood: proposal.mood || '平衡、協調、具提案說服力',
      summary: proposal.summary || '依據情境與視覺層級所建議之色彩配置方案。',
      swatches: sanitizedSwatches,
    };
  });
}

/**
 * Transparent local structured palette engine used when GEMINI_API_KEY is not configured.
 * Supports 5+ turns of natural language refinement while strictly preserving locked swatches.
 */
export function generateStructuredFallbackResponse(
  input: ChatEngineInput,
  messageId: string
): { assistantMessage: string; proposals: PaletteProposal[] } {
  const presets = loadPresets();
  const msg = input.message.toLowerCase();

  // Detect user adjustment intent from Chinese & English cues
  const wantsWarmer = /暖|溫潤|木|咖啡|秋|橘|陶|warm|cozy|wood/.test(msg);
  const wantsCooler = /冷|藍|清冷|專業|科技|靜|純淨|cool|blue|clean|tech/.test(msg);
  const wantsSofter = /柔|淡|低飽和|霧|安靜|莫蘭迪|soft|muted|pastel|calm/.test(msg);
  const wantsVivid = /亮|活潑|鮮明|記憶點|社群|吸睛|vivid|bright|vibrant/.test(msg);
  const wantsHighContrast = /對比|文字|清晰|可讀|菜單|標籤|contrast|readab|wcag/.test(msg);
  const wantsGreen = /綠|植|森|鼠尾草|自然|green|sage|nature|plant/.test(msg);

  const dhBase = wantsWarmer ? -14 : wantsCooler ? 18 : wantsGreen ? 8 : 0;
  const dsBase = wantsSofter ? -12 : wantsVivid ? 14 : 0;
  const dlBase = wantsSofter ? 5 : wantsHighContrast ? -4 : 0;
  const turnDrift = ((input.turnCount % 5) - 2) * 3;

  const targetBlocks = input.questContext?.targetBlocks?.map((b) => b.label) ?? [];

  const variantSpecs = [
    {
      suffix: '平衡協調版',
      dh: dhBase + turnDrift,
      ds: dsBase,
      dl: dlBase,
      moodNote: wantsWarmer ? '溫潤自然' : wantsCooler ? '純淨理性' : '平衡耐看',
    },
    {
      suffix: '柔和低彩版',
      dh: dhBase + 10 + turnDrift,
      ds: dsBase - 10,
      dl: dlBase + 4,
      moodNote: '柔和低飽和、久看不累',
    },
    {
      suffix: '焦點對比版',
      dh: dhBase - 8 + turnDrift,
      ds: dsBase + 8,
      dl: dlBase - 3,
      moodNote: '層次鮮明、重點突出',
    },
  ];

  // Reorder presets so the most contextually relevant preset comes first
  const orderedPresets = [...presets];
  if (wantsCooler || /保養|簡報|商務|skincare/.test(msg)) {
    orderedPresets.sort((a, b) => (a.id === 'preset_business_pro' ? -1 : b.id === 'preset_business_pro' ? 1 : 0));
  } else if (wantsVivid || /海報|社群|活動|ig|instagram/.test(msg)) {
    orderedPresets.sort((a, b) => (a.id === 'preset_vibrant_social' ? -1 : b.id === 'preset_vibrant_social' ? 1 : 0));
  } else {
    orderedPresets.sort((a, b) => (a.id === 'preset_natural_wood' ? -1 : b.id === 'preset_natural_wood' ? 1 : 0));
  }

  const baseSwatches =
    input.currentPalette && input.currentPalette.length >= 3 && input.turnCount > 0
      ? input.currentPalette
      : null;

  const rawProposals: PaletteProposal[] = variantSpecs.map((spec, idx) => {
    const preset = orderedPresets[idx % orderedPresets.length];
    const sourceSwatches = baseSwatches ? baseSwatches : preset.swatches;

    const adjustedSwatches: ColorSwatch[] = sourceSwatches.map((sw, sIdx) => {
      let newHex = shiftHex(sw.hex, spec.dh, spec.ds, spec.dl);
      if (wantsHighContrast && sw.role === 'ACCENT') {
        const [h, s] = hexToHsl(newHex);
        newHex = hslToHex(h, Math.min(s, 35), 14);
      }
      if (wantsHighContrast && sw.role === 'SECONDARY' && sIdx === 1) {
        const [h, s] = hexToHsl(newHex);
        newHex = hslToHex(h, Math.min(s, 18), 94);
      }

      const assignedBlock =
        targetBlocks[sIdx] || sw.targetBlock || (sw.role === 'PRIMARY' ? '主視覺區塊' : '輔助區塊');

      const refinementTag =
        input.turnCount > 0
          ? `（第 ${input.turnCount + 1} 輪依「${input.message.slice(0, 18)}」微調）`
          : '';

      return {
        ...sw,
        id: `sw_${messageId}_${idx}_${sIdx}`,
        hex: normalizeHex(newHex),
        targetBlock: assignedBlock,
        reason: `${sw.reason}${refinementTag}`,
        status: 'PENDING_CONFIRMATION',
        locked: false,
        sourceMessageId: messageId,
      };
    });

    return {
      id: `prop_${messageId}_${idx}`,
      name: baseSwatches
        ? `修訂提案 ${idx + 1}・${spec.suffix}`
        : `${preset.name}（${spec.suffix}）`,
      mood: `${spec.moodNote}${input.questContext?.clientGoal ? `・${input.questContext.clientGoal}` : ''}`,
      summary: baseSwatches
        ? `延續上一輪選色脈絡，針對「${input.message.slice(0, 28)}」調整色相與明度層次。`
        : preset.summary,
      swatches: adjustedSwatches,
    };
  });

  const enforced = enforcePaletteConstraints(rawProposals, input.lockedSwatches, messageId);

  const lockedNotice =
    input.lockedSwatches.length > 0
      ? `已完整保留您鎖定的 ${input.lockedSwatches.length} 組色彩（${input.lockedSwatches
          .map((s) => `${s.name} ${s.hex}`)
          .join('、')}），並針對未鎖定區塊提供 3 組微調提案。`
      : `已根據您的需求規劃 3 組結構化配色方案（每組包含主色 Primary、輔色 Secondary、點綴色 Accent）。`;

  const assistantMessage = `${lockedNotice} 所有 AI 推薦理由預設皆標記為「待確認（PENDING_CONFIRMATION）」，請挑選方案後於右側工作台確認或改寫您的設計理念。`;

  return { assistantMessage, proposals: enforced };
}

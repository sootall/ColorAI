import type {
  ColorSwatch,
  IdeaGraphData,
  QuestDefinition,
  QuestEvaluationScore,
} from '../types';

export const HEX_COLOR_REGEX = /^#([A-Fa-f0-9]{6})$/;

export function isValidHex(hex: string): boolean {
  return HEX_COLOR_REGEX.test(hex.trim());
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = isValidHex(hex) ? hex.trim().slice(1) : '8FA38B';
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const { r: r255, g: g255, b: b255 } = hexToRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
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
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/**
 * WCAG 2.2 Relative Luminance
 */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel: number) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * WCAG 2.2 Contrast Ratio (1.0 to 21.0)
 */
export function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = getRelativeLuminance(hex1);
  const l2 = getRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface WcagLevelResult {
  ratio: number;
  aaNormal: boolean; // >= 4.5
  aaLarge: boolean; // >= 3.0
  aaaNormal: boolean; // >= 7.0
  label: string;
}

export function evaluateWcagContrast(fgHex: string, bgHex: string): WcagLevelResult {
  const ratio = getContrastRatio(fgHex, bgHex);
  const aaaNormal = ratio >= 7;
  const aaNormal = ratio >= 4.5;
  const aaLarge = ratio >= 3.0;
  const label = aaaNormal
    ? 'AAA 極佳可讀'
    : aaNormal
      ? 'AA 一般字級通過'
      : aaLarge
        ? 'AA 大字通過'
        : '對比度不足';
  return { ratio, aaNormal, aaLarge, aaaNormal, label };
}

export function getBestTextColorForBg(bgHex: string): '#1A1A18' | '#FFFFFF' {
  const darkRatio = getContrastRatio('#1A1A18', bgHex);
  const lightRatio = getContrastRatio('#FFFFFF', bgHex);
  return darkRatio >= lightRatio ? '#1A1A18' : '#FFFFFF';
}

export function classifyHueFamily(hex: string): string {
  const { h, s, l } = hexToHsl(hex);
  if (s <= 18) {
    return h >= 20 && h <= 65 ? 'warm-neutral' : 'neutral';
  }
  if (l < 22 && s < 35) return 'earth';
  if (h >= 70 && h <= 165) return 'green';
  if (h > 165 && h <= 200) return 'teal';
  if (h > 200 && h <= 255) return 'blue';
  if (h >= 15 && h < 70) return s < 48 ? 'earth' : 'warm';
  return 'accent';
}

/**
 * Four-dimensional Quest Evaluation Model (Section 4)
 * 1. Constraint Match (30%)
 * 2. Readability via WCAG 2.2 (25%)
 * 3. Color Role Completeness (20%)
 * 4. Rationale Integrity (25%)
 */
export function evaluateQuestProject(
  quest: QuestDefinition,
  swatches: ColorSwatch[],
  graph: IdeaGraphData
): QuestEvaluationScore {
  const w = quest.scoringWeights;

  // 1. Constraint Match (30%)
  let matchedCount = 0;
  let saturationPassCount = 0;
  for (const sw of swatches) {
    const family = classifyHueFamily(sw.hex);
    const { s } = hexToHsl(sw.hex);
    if (
      quest.constraints.preferredHueFamilies.includes(family) ||
      family === 'neutral' ||
      family === 'warm-neutral'
    ) {
      matchedCount++;
    }
    if (s <= quest.constraints.maxSaturation + 10) {
      saturationPassCount++;
    }
  }
  const denom = Math.max(swatches.length, 1);
  const constraintScore = Math.round(
    ((matchedCount / denom) * 0.65 + (saturationPassCount / denom) * 0.35) * 100
  );
  const constraintFeedback =
    constraintScore >= 80
      ? `色系與飽和度高度貼合「${quest.clientGoal}」的委託限制條件。`
      : `部分色票彩度或色相稍微偏離「${quest.constraints.preferredHueDescription}」，可嘗試降低飽和度或調整主色。`;

  // 2. Readability (25%) — best foreground/background contrast pair in palette
  let bestContrast = 1;
  for (let i = 0; i < swatches.length; i++) {
    for (let j = i + 1; j < swatches.length; j++) {
      const r = getContrastRatio(swatches[i].hex, swatches[j].hex);
      if (r > bestContrast) bestContrast = r;
    }
  }
  const readabilityScore =
    bestContrast >= 7
      ? 100
      : bestContrast >= 4.5
        ? Math.round(85 + ((bestContrast - 4.5) / 2.5) * 15)
        : bestContrast >= 3.0
          ? Math.round(60 + ((bestContrast - 3.0) / 1.5) * 24)
          : Math.round((bestContrast / 3.0) * 55);
  const readabilityFeedback =
    bestContrast >= 4.5
      ? `色票組內最高文字與背景對比度達 ${bestContrast}:1，符合 WCAG 2.2 AA 一般字級（≥ 4.5:1）標準。`
      : bestContrast >= 3.0
        ? `最高對比度為 ${bestContrast}:1（符合大字 ≥ 3:1），建議加深點綴色或調淺背景色以達一般字級 4.5:1。`
        : `目前最高對比度僅 ${bestContrast}:1，文字可讀性不足，建議加入高明度差的深淺色組合。`;

  // 3. Color Role Completeness (20%)
  const presentRoles = new Set(swatches.map((s) => s.role));
  const requiredRoles = quest.constraints.requiredRoles;
  const roleHits = requiredRoles.filter((r) => presentRoles.has(r)).length;
  const countBonus = swatches.length >= 3 && swatches.length <= 5 ? 1 : 0.7;
  const roleScore = Math.round(((roleHits / Math.max(requiredRoles.length, 1)) * 0.8 + countBonus * 0.2) * 100);
  const roleFeedback =
    roleHits === requiredRoles.length
      ? `完整配置主色（Primary）、輔色（Secondary）與點綴色（Accent），層次分工清晰。`
      : `尚缺少部分色彩角色（需齊備 Primary / Secondary / Accent），建議補齊視覺層級配置。`;

  // 4. Rationale Integrity (25%)
  const confirmedSwatches = swatches.filter((s) => s.status === 'CONFIRMED').length;
  const reasonNodes = graph.nodes.filter((n) => n.type === 'REASON');
  const confirmedReasonNodes = reasonNodes.filter((n) => n.status === 'CONFIRMED').length;
  const evidenceNodes = graph.nodes.filter((n) => n.type === 'EVIDENCE' && n.messageId);
  const totalReasons = Math.max(swatches.length, reasonNodes.length, 1);
  const confirmedCount = Math.max(confirmedSwatches, confirmedReasonNodes);
  const confirmRatio = Math.min(1, confirmedCount / totalReasons);
  const evidenceRatio = Math.min(1, evidenceNodes.length / Math.max(swatches.length, 1));
  const rationaleScore = Math.round((confirmRatio * 0.7 + evidenceRatio * 0.3) * 100);
  const rationaleFeedback =
    confirmRatio >= 1
      ? `所有色彩理由皆已由您親手確認定稿，且具備 ${evidenceNodes.length} 筆對話證據可雙向追溯。`
      : `目前尚有 ${totalReasons - confirmedCount} 項理由處於「待確認（PENDING_CONFIRMATION）」狀態，請確認或改寫以完善提案說服力。`;

  const totalScore = Math.round(
    constraintScore * w.constraintMatch +
      readabilityScore * w.readability +
      roleScore * w.roleCompleteness +
      rationaleScore * w.rationaleIntegrity
  );

  return {
    totalScore,
    dimensions: {
      constraintMatch: { score: constraintScore, weight: w.constraintMatch, feedback: constraintFeedback },
      readability: {
        score: readabilityScore,
        weight: w.readability,
        bestContrast,
        feedback: readabilityFeedback,
      },
      roleCompleteness: { score: roleScore, weight: w.roleCompleteness, feedback: roleFeedback },
      rationaleIntegrity: {
        score: rationaleScore,
        weight: w.rationaleIntegrity,
        confirmedCount,
        totalCount: totalReasons,
        feedback: rationaleFeedback,
      },
    },
    qualitativeNote:
      '質化提示：以上指標僅衡量委託限制、WCAG 2.2 可讀性與決策脈絡完整度；色彩審美與情感表達具主觀與文化差異，本系統不對美感設絕對標準分，鼓勵您以理念圖譜向他人闡述自己的設計主張。',
    evaluatedAt: new Date().toISOString(),
  };
}

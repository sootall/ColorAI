import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock3,
  Eye,
  Lock,
  Network,
  Unlock,
} from 'lucide-react';
import type { ColorRole, ColorSwatch } from '../types';
import { evaluateWcagContrast, isValidHex } from '../utils/wcag';

interface PropertySidebarProps {
  swatches: ColorSwatch[];
  mode: 'QUEST' | 'STUDIO';
  onUpdateSwatch: (swatchId: string, patch: Partial<ColorSwatch>) => void;
  onConfirmAllReasons: () => void;
  onSyncAndOpenGraph: () => void;
  onOpenQuestEvaluation?: () => void;
}

const ROLE_LABELS: Record<ColorRole, string> = {
  PRIMARY: '主色 Primary',
  SECONDARY: '輔色 Secondary',
  ACCENT: '點綴 Accent',
};

export const PropertySidebar: React.FC<PropertySidebarProps> = ({
  swatches,
  mode,
  onUpdateSwatch,
  onConfirmAllReasons,
  onSyncAndOpenGraph,
  onOpenQuestEvaluation,
}) => {
  const [fgIndex, setFgIndex] = useState(() => Math.max(swatches.length - 1, 0));
  const [bgIndex, setBgIndex] = useState(1);
  const [hexDrafts, setHexDrafts] = useState<Record<string, string>>({});

  const confirmedCount = swatches.filter((s) => s.status === 'CONFIRMED').length;

  const safeFg = swatches[Math.min(fgIndex, Math.max(swatches.length - 1, 0))];
  const safeBg = swatches[Math.min(bgIndex, Math.max(swatches.length - 1, 0))];

  const wcagResult = useMemo(() => {
    if (!safeFg || !safeBg) return null;
    return evaluateWcagContrast(safeFg.hex, safeBg.hex);
  }, [safeFg, safeBg]);

  const handleHexChange = (sw: ColorSwatch, value: string) => {
    const normalized = value.startsWith('#') ? value.toUpperCase() : `#${value.toUpperCase()}`;
    setHexDrafts((prev) => ({ ...prev, [sw.id]: normalized }));
    if (isValidHex(normalized)) {
      onUpdateSwatch(sw.id, { hex: normalized });
    }
  };

  return (
    <aside className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#ECEAE4] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[#1A1A18]">色票屬性與理由確認</h2>
          <p className="text-[11px] text-[#62605A]">
            已定稿 {confirmedCount} / {swatches.length} 項理由（R02 人類確認）
          </p>
        </div>
        {confirmedCount < swatches.length && (
          <button
            type="button"
            onClick={onConfirmAllReasons}
            className="rounded-lg bg-[#EEF5F2] px-2.5 py-1 text-[11px] font-semibold text-[#2F6F5E] transition-colors hover:bg-[#DCECE5]"
          >
            全部確認
          </button>
        )}
      </div>

      {/* Swatches list */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
        {swatches.map((sw) => {
          const draft = hexDrafts[sw.id] ?? sw.hex;
          const hexInvalid = !isValidHex(draft);
          const isConfirmed = sw.status === 'CONFIRMED';

          return (
            <div
              key={sw.id}
              className={`rounded-xl border p-3 transition-colors ${
                isConfirmed
                  ? 'border-[#C9E2D8] bg-[#FAFDFC]'
                  : 'border-[#E6E3DC] bg-[#FAF9F6]'
              }`}
            >
              {/* Top row: Swatch color + Name + Lock */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-black/15 shadow-2xs">
                    <input
                      type="color"
                      value={sw.hex}
                      onChange={(e) => {
                        const upper = e.target.value.toUpperCase();
                        setHexDrafts((prev) => ({ ...prev, [sw.id]: upper }));
                        onUpdateSwatch(sw.id, { hex: upper });
                      }}
                      className="absolute -inset-2 h-12 w-12 cursor-pointer opacity-0"
                      aria-label={`調整 ${sw.name} 色彩`}
                    />
                    <span
                      className="block h-full w-full"
                      style={{ backgroundColor: sw.hex }}
                    />
                  </label>
                  <div>
                    <input
                      type="text"
                      value={sw.name}
                      onChange={(e) => onUpdateSwatch(sw.id, { name: e.target.value })}
                      className="w-28 bg-transparent text-xs font-semibold text-[#1A1A18] outline-none focus:underline"
                    />
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <select
                        value={sw.role}
                        onChange={(e) =>
                          onUpdateSwatch(sw.id, { role: e.target.value as ColorRole })
                        }
                        className="rounded bg-white px-1 py-0.5 text-[10px] font-medium text-[#52504A] outline-none ring-1 ring-[#E2DFD7]"
                      >
                        {(['PRIMARY', 'SECONDARY', 'ACCENT'] as ColorRole[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => handleHexChange(sw, e.target.value)}
                    maxLength={7}
                    className={`w-[74px] rounded-md border px-1.5 py-1 text-center font-mono text-[11px] uppercase outline-none ${
                      hexInvalid
                        ? 'border-red-400 bg-red-50 text-red-700'
                        : 'border-[#DFDCD4] bg-white text-[#1A1A18] focus:border-[#2F6F5E]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateSwatch(sw.id, { locked: !sw.locked })}
                    className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                      sw.locked
                        ? 'border-[#2F6F5E] bg-[#2F6F5E] text-white'
                        : 'border-[#DFDCD4] bg-white text-[#62605A] hover:text-[#1A1A18]'
                    }`}
                    title={sw.locked ? '已鎖定：下一輪對話將保留此色' : '鎖定此色於對話微調時保持不變'}
                  >
                    {sw.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {hexInvalid && (
                <p className="mt-1 text-[10px] text-red-600">
                  HEX 格式須為 6 位色碼（例：#8FA38B）
                </p>
              )}

              {/* Target block */}
              <div className="mt-2.5 flex items-center gap-1.5 text-[11px]">
                <span className="shrink-0 text-[#62605A]">對應區塊：</span>
                <input
                  type="text"
                  value={sw.targetBlock}
                  onChange={(e) => onUpdateSwatch(sw.id, { targetBlock: e.target.value })}
                  className="flex-1 rounded border border-transparent bg-white/80 px-1.5 py-0.5 text-[11px] font-medium text-[#1A1A18] outline-none focus:border-[#2F6F5E]"
                />
              </div>

              {/* Editable Rationale & Confirmation */}
              <div className="mt-2">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[10px] font-medium text-[#62605A]">設計選色理由</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isConfirmed
                        ? 'bg-[#E6F4EE] text-[#245A4C]'
                        : 'bg-[#FFF3E6] text-[#B85719]'
                    }`}
                  >
                    {isConfirmed ? (
                      <>
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        已確認定稿
                      </>
                    ) : (
                      <>
                        <Clock3 className="h-2.5 w-2.5" />
                        待人類確認
                      </>
                    )}
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={sw.reason}
                  onChange={(e) =>
                    onUpdateSwatch(sw.id, {
                      reason: e.target.value,
                    })
                  }
                  className="w-full resize-none rounded-lg border border-[#E2DFD7] bg-white p-2 text-[11px] leading-relaxed text-[#262522] outline-none focus:border-[#2F6F5E]"
                />
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="font-mono text-[10px] text-[#8C8980]">
                    來源：{sw.sourceMessageId ? `#${sw.sourceMessageId.slice(-4)}` : '初始提案'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSwatch(sw.id, {
                        status: isConfirmed ? 'PENDING_CONFIRMATION' : 'CONFIRMED',
                      })
                    }
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      isConfirmed
                        ? 'border border-[#DDD9CE] bg-white text-[#62605A] hover:bg-[#F4F2ED]'
                        : 'bg-[#2F6F5E] text-white hover:bg-[#24594B]'
                    }`}
                  >
                    {isConfirmed ? '改回待確認' : '確認定稿理由'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {/* WCAG 2.2 Live Contrast Checker */}
        {wcagResult && safeFg && safeBg && (
          <div className="rounded-xl border border-[#E6E3DC] bg-[#F8F7F4] p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1A1A18]">
                <Eye className="h-3.5 w-3.5 text-[#2F6F5E]" />
                <span>WCAG 2.2 即時可讀性檢測</span>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                  wcagResult.aaNormal
                    ? 'bg-[#E6F4EE] text-[#245A4C]'
                    : wcagResult.aaLarge
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#FEE2E2] text-[#B91C1C]'
                }`}
              >
                {wcagResult.ratio}:1
              </span>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
              <label className="space-y-1">
                <span className="text-[#62605A]">前景文字色</span>
                <select
                  value={Math.min(fgIndex, swatches.length - 1)}
                  onChange={(e) => setFgIndex(Number(e.target.value))}
                  className="w-full rounded-md border border-[#DFDCD4] bg-white px-2 py-1 text-[11px]"
                >
                  {swatches.map((s, idx) => (
                    <option key={s.id} value={idx}>
                      {s.name} ({s.hex})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#62605A]">背景底色</span>
                <select
                  value={Math.min(bgIndex, swatches.length - 1)}
                  onChange={(e) => setBgIndex(Number(e.target.value))}
                  className="w-full rounded-md border border-[#DFDCD4] bg-white px-2 py-1 text-[11px]"
                >
                  {swatches.map((s, idx) => (
                    <option key={s.id} value={idx}>
                      {s.name} ({s.hex})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div
              className="mt-2.5 flex items-center justify-between rounded-lg border border-black/10 px-3 py-2"
              style={{ backgroundColor: safeBg.hex, color: safeFg.hex }}
            >
              <span className="text-xs font-semibold">Aa 標題與內文預覽文字</span>
              <span className="text-[10px] font-medium">{wcagResult.label}</span>
            </div>
          </div>
        )}
      </div>

      {/* Footer CTAs */}
      <div className="space-y-2 border-t border-[#ECEAE4] bg-[#FAF9F6] p-3">
        {mode === 'QUEST' && onOpenQuestEvaluation && (
          <button
            type="button"
            onClick={onOpenQuestEvaluation}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D97736] bg-[#FFF5EC] px-3 py-2 text-xs font-semibold text-[#B85719] transition-colors hover:bg-[#FEE8D5]"
          >
            <Award className="h-4 w-4" />
            <span>四維度任務結算回饋</span>
          </button>
        )}
        <button
          type="button"
          onClick={onSyncAndOpenGraph}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1A1A18] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#2F6F5E]"
        >
          <Network className="h-4 w-4" />
          <span>定稿並開啟 3D 理念圖譜</span>
        </button>
      </div>
    </aside>
  );
};

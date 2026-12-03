import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  ImagePlus,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import type { ColorSwatch, ImageEditAttemptLog } from '../types';
import { getBestTextColorForBg } from '../utils/wcag';
import { resolveAssetUrl } from '../utils/assetUrl';

interface ImageCanvasProps {
  projectName: string;
  originalImage?: string;
  editedImage?: string;
  activePalette: ColorSwatch[];
  isOutOfSync: boolean;
  recoloring: boolean;
  editLogs: ImageEditAttemptLog[];
  lastError?: string | null;
  geminiConfigured: boolean;
  onUploadImage: (dataUrl: string, fileName: string) => void;
  onRunSemanticRecolor: () => Promise<void>;
}

export const ImageCanvas: React.FC<ImageCanvasProps> = ({
  projectName,
  originalImage,
  editedImage,
  activePalette,
  isOutOfSync,
  recoloring,
  editLogs,
  lastError,
  geminiConfigured,
  onUploadImage,
  onRunSemanticRecolor,
}) => {
  const [curtainPos, setCurtainPos] = useState(50);
  const [showLogs, setShowLogs] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const handleFile = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      alert('請上傳 JPG、PNG 或 WebP 格式的圖片檔案。');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadImage(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateCurtainFromClientX = (clientX: number) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setCurtainPos(Math.max(0, Math.min(100, Math.round(pct))));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateCurtainFromClientX(e.clientX);
  };

  const primarySwatch = activePalette.find((s) => s.role === 'PRIMARY') ?? activePalette[0];
  const secondarySwatch = activePalette.find((s) => s.role === 'SECONDARY') ?? activePalette[1];
  const accentSwatch = activePalette.find((s) => s.role === 'ACCENT') ?? activePalette[activePalette.length - 1];

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-xs">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEAE4] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-[#1A1A18]">語意改色對比畫布</span>
          <span className="rounded-full bg-[#EEF5F2] px-2 py-0.5 text-[10px] font-semibold text-[#2F6F5E]">
            零遮罩全自動 F02
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-[#DDD9CE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3A3934] transition-colors hover:bg-[#F8F7F4]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{originalImage ? '更換照片' : '上傳照片'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              showLogs
                ? 'border-[#1A1A18] bg-[#1A1A18] text-white'
                : 'border-[#DDD9CE] bg-white text-[#3A3934] hover:bg-[#F8F7F4]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>紀錄 ({editLogs.length})</span>
          </button>

          <button
            type="button"
            disabled={!originalImage || recoloring || activePalette.length === 0}
            onClick={onRunSemanticRecolor}
            className="flex items-center gap-1.5 rounded-lg bg-[#2F6F5E] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#24594B] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {recoloring ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>語意改色中…</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>{editedImage ? '重新語意改色' : '執行全自動語意改色'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Out-of-Sync Warning Banner (AGENTS.md 5.3 & F03 AC) */}
      {isOutOfSync && (
        <div className="flex items-center justify-between gap-3 border-b border-[#F2C7A4] bg-[#FFF5EC] px-4 py-2 text-xs text-[#A84E14]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>圖譜與圖片尚未同步（isOutOfSync）</strong>：您已調整色票或圖譜色碼，請點擊「執行全自動語意改色」更新影像版本。
            </span>
          </div>
          {originalImage && (
            <button
              type="button"
              disabled={recoloring}
              onClick={onRunSemanticRecolor}
              className="flex shrink-0 items-center gap-1 rounded-md bg-[#D97736] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#BF6226]"
            >
              <RefreshCw className="h-3 w-3" />
              立即同步改色
            </button>
          )}
        </div>
      )}

      {/* Non-crashing failure retention notice (F02 AC) */}
      {lastError && (
        <div className="flex items-start gap-2.5 border-b border-[#F4C7C7] bg-[#FEF4F4] px-4 py-2.5 text-xs text-[#991B1B]">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-0.5">
            <p className="font-semibold">改色請求未完成（原圖與狀態已安全保留）</p>
            <p className="text-[11px] leading-relaxed text-[#7F1D1D]">{lastError}</p>
          </div>
        </div>
      )}

      {/* Main Visual Stage */}
      <div
        className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-[#F2F0EB] p-4"
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
      >
        {originalImage ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3">
            {/* Curtain Slider Comparison Stage */}
            <div
              ref={stageRef}
              onPointerDown={(e) => {
                if (editedImage) updateCurtainFromClientX(e.clientX);
              }}
              onPointerMove={editedImage ? handlePointerMove : undefined}
              className={`relative aspect-video max-h-[460px] w-full max-w-[780px] overflow-hidden rounded-xl border border-[#DDD9CE] bg-[#1A1A18] shadow-sm select-none ${
                editedImage ? 'cursor-ew-resize' : ''
              }`}
            >
              {/* Base layer: Original image */}
              <img
                src={resolveAssetUrl(originalImage)}
                alt="原始照片"
                draggable={false}
                className="h-full w-full object-cover"
              />

              {/* Overlay layer: Semantically Recolored image clipped by curtain */}
              {editedImage && (
                <>
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - curtainPos}% 0 0)` }}
                  >
                    <img
                      src={resolveAssetUrl(editedImage)}
                      alt="全自動語意改色成果"
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  {/* Curtain Divider Line */}
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.45)]"
                    style={{ left: `${curtainPos}%` }}
                  >
                    <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#1A1A18]/85 text-white shadow-md">
                      <SlidersHorizontal className="h-4 w-4" />
                    </div>
                  </div>

                  {/* Labels */}
                  <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-[#2F6F5E]/90 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                    AI 語意改色成果
                  </span>
                  <span className="pointer-events-none absolute top-3 right-3 rounded-md bg-black/65 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                    原始照片
                  </span>
                </>
              )}

              {!editedImage && (
                <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                  原始照片・尚未套用改色
                </span>
              )}

              {recoloring && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-white backdrop-blur-[2px]">
                  <Loader2 className="h-8 w-8 animate-spin" />
                  <p className="text-sm font-semibold">後端多模態模型自動辨識語意區塊改色中…</p>
                  <p className="text-xs text-white/80">
                    保留非目標文字、光影與材質細節（內建自動重試保護）
                  </p>
                </div>
              )}
            </div>

            {/* Curtain Range Control & Current Palette Strip */}
            <div className="flex w-full max-w-[780px] flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E3DC] bg-white px-3.5 py-2.5">
              {editedImage ? (
                <div className="flex flex-1 items-center gap-3">
                  <span className="text-[11px] font-medium text-[#52504A]">對比捲簾</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={curtainPos}
                    onChange={(e) => setCurtainPos(Number(e.target.value))}
                    aria-label="左右滑動捲簾對比原圖與改色成果"
                    className="h-1.5 flex-1 accent-[#2F6F5E]"
                  />
                  <span className="w-10 text-right font-mono text-[11px] text-[#52504A]">
                    {curtainPos}%
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[11px] text-[#62605A]">
                  <span>
                    {geminiConfigured
                      ? '點擊右上角「執行全自動語意改色」即可依右側色票自動改色並啟用捲簾比對。'
                      : '提示：於後端 .env 設定 GEMINI_API_KEY 後即可執行真實多模態語意改色（系統嚴禁假濾鏡塗抹）。'}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-1">
                {activePalette.map((sw) => (
                  <div
                    key={sw.id}
                    className="h-5 w-5 rounded-md border border-black/15"
                    style={{ backgroundColor: sw.hex }}
                    title={`${sw.targetBlock}：${sw.name} (${sw.hex})`}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Pure Text Scenario Preview + Drag & Drop Upload */
          <div
            className={`flex w-full max-w-[680px] flex-col gap-4 rounded-2xl border-2 border-dashed p-6 transition-colors ${
              dragActive
                ? 'border-[#2F6F5E] bg-[#EEF5F2]'
                : 'border-[#D5D1C7] bg-white'
            }`}
          >
            {/* Live Editorial Specimen Card from active palette */}
            {primarySwatch && secondarySwatch && accentSwatch && (
              <div
                className="overflow-hidden rounded-xl border border-black/8 shadow-xs"
                style={{ backgroundColor: secondarySwatch.hex }}
              >
                <div
                  className="flex items-center justify-between px-5 py-3"
                  style={{
                    backgroundColor: primarySwatch.hex,
                    color: getBestTextColorForBg(primarySwatch.hex),
                  }}
                >
                  <span className="text-xs font-semibold tracking-wide uppercase">
                    純文字情境色票預覽 Specimen
                  </span>
                  <span className="font-mono text-xs">{primarySwatch.hex}</span>
                </div>
                <div className="p-5">
                  <h3
                    className="text-lg font-bold"
                    style={{ color: accentSwatch.hex }}
                  >
                    {projectName}
                  </h3>
                  <p
                    className="mt-1 text-xs leading-relaxed opacity-85"
                    style={{ color: getBestTextColorForBg(secondarySwatch.hex) }}
                  >
                    尚未上傳照片時，您可先透過左側對話打造純文字情境配色，並即時檢視文字與背景層次；隨時拖曳上傳任何真實照片即可啟動全自動語意改色。
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {activePalette.map((sw) => (
                      <span
                        key={sw.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/85 px-2.5 py-1 text-[11px] font-medium text-[#1A1A18]"
                      >
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: sw.hex }}
                        />
                        {sw.targetBlock} · <span className="font-mono">{sw.hex}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col items-center justify-center py-3 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F4F2ED] text-[#2F6F5E]">
                <ImagePlus className="h-5 w-5" />
              </div>
              <p className="mt-2.5 text-sm font-semibold text-[#1A1A18]">
                拖曳上傳任意照片，體驗零遮罩全自動語意改色
              </p>
              <p className="mt-1 text-xs text-[#62605A]">
                支援 JPG、PNG、WebP（室內空間、商品、服飾、戶外場景皆適用，無須手動框選）
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 rounded-xl bg-[#1A1A18] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2F6F5E]"
              >
                選擇本機照片檔案
              </button>
            </div>
          </div>
        )}

        {/* Edit Logs Drawer */}
        {showLogs && (
          <div className="absolute right-4 bottom-4 left-4 z-20 max-h-56 overflow-y-auto rounded-xl border border-[#DDD9CE] bg-white/95 p-3.5 shadow-lg backdrop-blur-md">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#1A1A18]">
                語意改色執行與失敗備援紀錄（F02）
              </h3>
              <button
                type="button"
                onClick={() => setShowLogs(false)}
                className="text-xs text-[#62605A] hover:text-[#1A1A18]"
              >
                關閉
              </button>
            </div>
            {editLogs.length === 0 ? (
              <p className="py-3 text-center text-xs text-[#8C8980]">
                尚未執行語意改色請求。
              </p>
            ) : (
              <div className="space-y-2">
                {editLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-[#ECEAE4] bg-[#FAF9F6] p-2.5 text-[11px]"
                  >
                    <div className="flex items-start gap-2">
                      {log.status === 'SUCCESS' ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2F6F5E]" />
                      ) : (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                      )}
                      <div>
                        <p className="font-medium text-[#1A1A18]">
                          {log.status === 'SUCCESS' ? '改色成功' : `改色失敗 (${log.errorCode})`} ·{' '}
                          <span className="font-mono text-[#62605A]">{log.promptSummary}</span>
                        </p>
                        {log.errorMessage && (
                          <p className="mt-0.5 text-[#991B1B]">{log.errorMessage}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-[#62605A]">
                      <Clock className="h-3 w-3" />
                      <span>
                        {log.attempts}次 / {(log.durationMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

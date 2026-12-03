import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderKanban,
  Network,
  Palette,
  Plus,
  Trash2,
  Upload,
  ClipboardCheck,
} from 'lucide-react';
import { useProjects } from '../context/ProjectContext';
import { exportProjectBundle, importProjectBundle } from '../services/projectStorage';
import { resolveAssetUrl } from '../utils/assetUrl';
import type { ProjectRecord } from '../types';

type QaCategory = '室內' | '商品' | '服飾' | '戶外';
interface QaSampleItem {
  id: string;
  category: QaCategory;
  name: string;
  status: 'PASS' | 'FAIL' | 'PENDING';
}

const INITIAL_QA_SAMPLES: QaSampleItem[] = (['室內', '商品', '服飾', '戶外'] as QaCategory[]).flatMap(
  (category, cIdx) =>
    Array.from({ length: 5 }, (_, i) => ({
      id: `qa_${cIdx}_${i + 1}`,
      category,
      name: `${category}測試照 #${i + 1}`,
      status: 'PENDING' as const,
    }))
);

export const Projects: React.FC = () => {
  const navigate = useNavigate();
  const {
    projects,
    activeProject,
    selectProject,
    createStudioProject,
    deleteProjectById,
    refreshProjects,
  } = useProjects();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [showQaPanel, setShowQaPanel] = useState(false);
  const [qaItems, setQaItems] = useState<QaSampleItem[]>(INITIAL_QA_SAMPLES);

  const handleOpenIn = (project: ProjectRecord, target: '/studio' | '/graph') => {
    selectProject(project.id);
    navigate(target);
  };

  const handleImportFile = async (file?: File) => {
    if (!file) return;
    setImportMessage(null);
    try {
      const imported = await importProjectBundle(file);
      await refreshProjects();
      selectProject(imported.id);
      setImportMessage(`已成功匯入專案包：「${imported.name}」（含完整圖譜與對話紀錄）。`);
    } catch (err) {
      setImportMessage(err instanceof Error ? err.message : '匯入失敗，請確認檔案格式。');
    }
  };

  const cycleQaStatus = (id: string) => {
    setQaItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next =
          item.status === 'PENDING' ? 'PASS' : item.status === 'PASS' ? 'FAIL' : 'PENDING';
        return { ...item, status: next };
      })
    );
  };

  const passCount = qaItems.filter((q) => q.status === 'PASS').length;
  const evaluatedCount = qaItems.filter((q) => q.status !== 'PENDING').length;
  const passRate = Math.round((passCount / qaItems.length) * 100);

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-8 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF5F2] px-3 py-1 text-xs font-semibold text-[#2F6F5E]">
            <FolderKanban className="h-3.5 w-3.5" />
            <span>IndexedDB 本機專案庫 · 完整 JSON 專案包匯出／匯入</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#1A1A18] sm:text-3xl">
            我的色彩提案與版本紀錄
          </h1>
          <p className="mt-1.5 text-sm text-[#52504A]">
            免登入自動保存於本機 IndexedDB，匯出專案包包含原圖與改色版本、對話脈絡與 3D 理念圖譜資料。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => handleImportFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => setShowQaPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              showQaPanel
                ? 'border-[#1A1A18] bg-[#1A1A18] text-white'
                : 'border-[#DDD9CE] bg-white text-[#3A3934] hover:bg-[#F8F7F4]'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>T04 跨情境改色驗收表 (20張)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD9CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1A18] hover:bg-[#F8F7F4]"
          >
            <Upload className="h-4 w-4" />
            <span>匯入專案包 (.json)</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              await createStudioProject();
              navigate('/studio');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F6F5E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#24594B]"
          >
            <Plus className="h-4 w-4" />
            <span>建立新 Studio 專案</span>
          </button>
        </div>
      </div>

      {importMessage && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#C9E2D8] bg-[#EEF7F3] px-4 py-3 text-xs font-medium text-[#245A4C]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{importMessage}</span>
        </div>
      )}

      {/* T04 20-image QA Verification Tracker */}
      {showQaPanel && (
        <section className="mt-6 rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEAE4] pb-3.5">
            <div>
              <h2 className="text-sm font-bold text-[#1A1A18]">
                T04 跨情境 20 張改色驗收紀錄表（目標合格率 ≥ 80%，即 ≥ 16/20）
              </h2>
              <p className="mt-0.5 text-xs text-[#62605A]">
                點擊下方項目切換測試狀態（待測 → 合格 → 不合格），即時統計 F02 驗收指標。
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-[#52504A]">
                已測 {evaluatedCount}/20 · 合格 {passCount}/20
              </span>
              <span
                className={`rounded-full px-3 py-1 font-mono text-xs font-bold ${
                  passRate >= 80
                    ? 'bg-[#E6F4EE] text-[#245A4C]'
                    : 'bg-[#FFF3E6] text-[#B85719]'
                }`}
              >
                合格率 {passRate}%
              </span>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(['室內', '商品', '服飾', '戶外'] as QaCategory[]).map((cat) => (
              <div key={cat} className="rounded-xl border border-[#ECEAE4] bg-[#FAF9F6] p-3">
                <h3 className="mb-2 text-xs font-bold text-[#1A1A18]">{cat}場景（5 張）</h3>
                <div className="space-y-1.5">
                  {qaItems
                    .filter((i) => i.category === cat)
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => cycleQaStatus(item.id)}
                        className="flex w-full items-center justify-between rounded-lg border border-[#E6E3DC] bg-white px-2.5 py-1.5 text-xs transition-colors hover:border-[#2F6F5E]"
                      >
                        <span className="text-[#3A3934]">{item.name}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            item.status === 'PASS'
                              ? 'bg-[#E6F4EE] text-[#245A4C]'
                              : item.status === 'FAIL'
                                ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                : 'bg-[#F4F2ED] text-[#62605A]'
                          }`}
                        >
                          {item.status === 'PASS'
                            ? '合格'
                            : item.status === 'FAIL'
                              ? '不合格'
                              : '待測'}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Project Grid */}
      <section className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((proj) => {
          const isActive = activeProject?.id === proj.id;
          const confirmedReasons = proj.activePalette.filter((s) => s.status === 'CONFIRMED').length;

          return (
            <article
              key={proj.id}
              className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-xs transition-all ${
                isActive
                  ? 'border-[#2F6F5E] ring-1 ring-[#2F6F5E]/25'
                  : 'border-[#E6E3DC] hover:border-[#C9C4B8]'
              }`}
            >
              {/* Thumbnail */}
              <div className="relative h-40 overflow-hidden bg-[#F2F0EB]">
                {proj.editedImageDataUrl || proj.originalImageDataUrl ? (
                  <img
                    src={resolveAssetUrl(proj.editedImageDataUrl || proj.originalImageDataUrl)}
                    alt={proj.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center gap-2 p-6">
                    {proj.activePalette.map((s) => (
                      <div
                        key={s.id}
                        className="h-20 flex-1 rounded-xl border border-black/10 shadow-2xs"
                        style={{ backgroundColor: s.hex }}
                      />
                    ))}
                  </div>
                )}

                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold backdrop-blur-xs ${
                      proj.mode === 'QUEST'
                        ? 'bg-[#FFF3E6]/95 text-[#B85719]'
                        : 'bg-[#EEF5F2]/95 text-[#2F6F5E]'
                    }`}
                  >
                    {proj.mode}
                  </span>
                  {isActive && (
                    <span className="rounded-md bg-[#1A1A18]/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                      目前開啟
                    </span>
                  )}
                </div>

                {proj.isOutOfSync && (
                  <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[#FFF5EC]/95 px-2.5 py-1 text-[10px] font-semibold text-[#B85719]">
                    <AlertTriangle className="h-3 w-3" />
                    尚未同步改色
                  </span>
                )}
              </div>

              {/* Body */}
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <h2 className="truncate text-base font-bold text-[#1A1A18]">{proj.name}</h2>
                  <p className="mt-1 line-clamp-1 text-xs text-[#62605A]">{proj.clientGoal}</p>

                  {/* Swatches strip */}
                  <div className="mt-3 flex items-center gap-1.5">
                    {proj.activePalette.map((sw) => (
                      <span
                        key={sw.id}
                        className="h-5 w-7 rounded-md border border-black/12"
                        style={{ backgroundColor: sw.hex }}
                        title={`${sw.name} (${sw.hex})`}
                      />
                    ))}
                  </div>

                  {/* Stats */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#62605A]">
                    <span>圖譜 {proj.graph.nodes.length} 節點</span>
                    <span>·</span>
                    <span>
                      定稿理由 {confirmedReasons}/{proj.activePalette.length}
                    </span>
                    <span>·</span>
                    <span>對話 {proj.messages.length} 則</span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-[#8C8980]">
                    更新於 {new Date(proj.updatedAt).toLocaleString('zh-TW')}
                  </p>
                </div>

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#ECEAE4] pt-3">
                  <button
                    type="button"
                    onClick={() => handleOpenIn(proj, '/studio')}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#1A1A18] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6F5E]"
                  >
                    <Palette className="h-3.5 w-3.5" />
                    Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenIn(proj, '/graph')}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#DDD9CE] bg-[#F8F7F4] px-2.5 py-1.5 text-xs font-semibold text-[#1A1A18] hover:bg-[#ECEAE4]"
                  >
                    <Network className="h-3.5 w-3.5" />
                    圖譜
                  </button>
                  <button
                    type="button"
                    onClick={() => exportProjectBundle(proj)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDD9CE] bg-white text-[#3A3934] hover:border-[#2F6F5E] hover:text-[#2F6F5E]"
                    title="匯出完整 JSON 專案包"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`確定要刪除「${proj.name}」嗎？`)) {
                        deleteProjectById(proj.id);
                      }
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#F3C5C5] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]"
                    title="刪除專案"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
};

import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  FolderKanban,
  Layers,
  Network,
  Palette,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useProjects } from '../context/ProjectContext';
import { resolveAssetUrl } from '../utils/assetUrl';

export const Home: React.FC = () => {
  const navigate = useNavigate();
  const { activeProject, createStudioProject } = useProjects();

  const handleStartNewStudio = async () => {
    await createStudioProject();
    navigate('/studio');
  };

  return (
    <main className="mx-auto max-w-[1320px] px-4 py-10 lg:px-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#E6E3DC] bg-white p-8 shadow-xs lg:p-12">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#2F6F5E]/8 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-48 h-64 w-64 rounded-full bg-[#D97736]/8 blur-3xl" />

        <div className="relative grid gap-8 lg:grid-cols-[1.25fr_0.95fr] lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D4E6DF] bg-[#EEF7F3] px-3 py-1 text-xs font-semibold text-[#245A4C]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>COLORVERSE 2.0 色譜知圖 · 雙模式色彩決策工作台</span>
            </div>

            <h1 className="mt-5 text-3xl leading-tight font-bold tracking-tight text-[#1A1A18] sm:text-4xl lg:text-[42px]">
              不只挑出色票，更讓每個
              <span className="text-[#2F6F5E]">選色理由</span>
              都有跡可循
            </h1>

            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#52504A] sm:text-base">
              專為專題展示、社群圖卡、海報與視覺提案打造。結合
              <strong className="font-semibold text-[#1A1A18]"> 70% 極簡專業創作工作流</strong>
              與
              <strong className="font-semibold text-[#1A1A18]"> 30% 活潑互動學習引導</strong>
              ，從多輪對話推薦、零遮罩全自動照片語意改色，一路串接至可編輯之 3D 設計理念圖譜。
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/quest"
                className="inline-flex items-center gap-2 rounded-xl bg-[#2F6F5E] px-5 py-3 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#24594B]"
              >
                <Compass className="h-4 w-4" />
                <span>開始遊戲挑戰模式 (Quest)</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={handleStartNewStudio}
                className="inline-flex items-center gap-2 rounded-xl border border-[#1A1A18] bg-[#1A1A18] px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-[#33322E]"
              >
                <Palette className="h-4 w-4" />
                <span>開啟自由創作模式 (Studio)</span>
              </button>
              {activeProject && (
                <Link
                  to="/studio"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DDD9CE] bg-[#F8F7F4] px-4 py-3 text-sm font-medium text-[#1A1A18] transition-colors hover:bg-[#ECEAE4]"
                >
                  <span>繼續編輯：{activeProject.name.slice(0, 14)}…</span>
                </Link>
              )}
            </div>
          </div>

          {/* Visual Preview Card */}
          <div className="rounded-2xl border border-[#E6E3DC] bg-[#F8F7F4] p-4">
            <div className="overflow-hidden rounded-xl border border-[#DDD9CE] bg-white">
              <img
                src={resolveAssetUrl('/assets/quests/cafe_quest_base.jpg')}
                alt="咖啡店空間委託任務基準照"
                className="aspect-video w-full object-cover"
              />
              <div className="p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#1A1A18]">
                    主題 → 區塊 → 色彩 → 理由 → 對話依據
                  </span>
                  <span className="rounded-full bg-[#EEF5F2] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#2F6F5E]">
                    100% 雙向追溯
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {[
                    { name: '鼠尾草霧綠', hex: '#8FA38B', role: 'Primary' },
                    { name: '暖燕麥亞麻', hex: '#EFEAE0', role: 'Secondary' },
                    { name: '原木胡桃', hex: '#9C7654', role: 'Secondary' },
                    { name: '深焙炭褐', hex: '#2E2621', role: 'Accent' },
                  ].map((c) => (
                    <div key={c.hex} className="rounded-lg border border-black/8 bg-white p-1.5">
                      <div
                        className="h-7 rounded-md"
                        style={{ backgroundColor: c.hex }}
                      />
                      <p className="mt-1 truncate text-[10px] font-medium text-[#1A1A18]">
                        {c.name}
                      </p>
                      <p className="font-mono text-[9px] text-[#62605A]">{c.hex}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dual Mode Cards */}
      <section className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-xs transition-all hover:border-[#D97736]/60">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF3E6] text-[#C25E1E]">
                <Compass className="h-5 w-5" />
              </div>
              <span className="rounded-full bg-[#FFF5EC] px-2.5 py-1 text-xs font-semibold text-[#B85719]">
                30% 互動引導入口
              </span>
            </div>
            <h2 className="mt-4 text-xl font-bold text-[#1A1A18]">遊戲挑戰模式（Quest）</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#52504A]">
              承接真實感虛擬設計委託（如靜謐咖啡館空間改造、極簡保養品包裝），在明確的色系與可讀性限制下與 AI 對話微調，並透過四維度指標檢驗提案邏輯。無排行榜與商城干擾。
            </p>
            <ul className="mt-4 space-y-1.5 text-xs text-[#52504A]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D97736]" />
                任務限制符合度 (30%) + WCAG 2.2 可讀性 (25%)
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D97736]" />
                色彩角色完整度 (20%) + 人類確認理念完整度 (25%)
              </li>
            </ul>
          </div>
          <Link
            to="/quest"
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-[#D97736] bg-[#FFF8F2] px-4 py-2.5 text-sm font-semibold text-[#B85719] transition-colors hover:bg-[#D97736] hover:text-white"
          >
            <span>瀏覽委託關卡</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-xs transition-all hover:border-[#2F6F5E]/60">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF5F2] text-[#2F6F5E]">
                <Palette className="h-5 w-5" />
              </div>
              <span className="rounded-full bg-[#EEF5F2] px-2.5 py-1 text-xs font-semibold text-[#2F6F5E]">
                70% 極簡專業工作流
              </span>
            </div>
            <h2 className="mt-4 text-xl font-bold text-[#1A1A18]">自由創作模式（Studio）</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#52504A]">
              上傳任意 JPG/PNG/WebP 照片或直接輸入純文字專題情境，透過多輪對話鎖定滿意色彩、呼叫後端安全代理執行零遮罩全自動語意改色，並以左右捲簾即時對比。
            </p>
            <ul className="mt-4 space-y-1.5 text-xs text-[#52504A]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#2F6F5E]" />
                支援 5+ 輪自然語言微調，精準保留鎖定色彩
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#2F6F5E]" />
                無須手動框選遮罩，失敗自動重試並安全保留原圖
              </li>
            </ul>
          </div>
          <div className="mt-6 flex gap-2.5">
            <button
              type="button"
              onClick={handleStartNewStudio}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#2F6F5E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#24594B]"
            >
              <span>建立新創作專案</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <Link
              to="/studio"
              className="flex items-center justify-center rounded-xl border border-[#DDD9CE] bg-white px-4 py-2.5 text-sm font-medium text-[#1A1A18] hover:bg-[#F8F7F4]"
            >
              進入目前專案
            </Link>
          </div>
        </div>
      </section>

      {/* Core Shared Engine (F01 - F03) */}
      <section className="mt-8 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#2F6F5E]">
            <Layers className="h-4 w-4" />
            <span>F01 結構化對話配色</span>
          </div>
          <h3 className="mt-2 text-base font-bold text-[#1A1A18]">AI 候選、人類定稿</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#52504A]">
            每輪必回傳 3 組合法 HEX JSON 方案（Primary / Secondary / Accent），所有推薦理由預設標記為待確認（PENDING_CONFIRMATION），拒絕 AI 代筆編造理念。
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#3B6FD4]">
            <Network className="h-4 w-4" />
            <span>F03 3D + 2D 理念圖譜</span>
          </div>
          <h3 className="mt-2 text-base font-bold text-[#1A1A18]">可編輯決策脈絡網</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#52504A]">
            整合 3D 空間心智圖與鍵盤友善之 2D 樹狀清單備援，支援節點編修與多步復原（Undo），修改色碼未重算影像時自動顯示同步警示。
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#B85719]">
            <ShieldCheck className="h-4 w-4" />
            <span>本機安全與專案包</span>
          </div>
          <h3 className="mt-2 text-base font-bold text-[#1A1A18]">免登入、可攜式專案</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#52504A]">
            透過瀏覽器 IndexedDB 保存完整版本，一鍵匯出／匯入含圖片、對話紀錄與圖譜 JSON 的完整專案包；API 金鑰完全隔離於後端代理。
          </p>
        </div>
      </section>

      {/* Bottom quick links */}
      <section className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6E3DC] bg-[#F2F0EB] px-6 py-4 text-xs text-[#52504A]">
        <div className="flex items-center gap-2">
          <FolderKanban className="h-4 w-4 text-[#1A1A18]" />
          <span>已內建「森隅手沖咖啡室」範例專案，可直接預覽 3D 理念圖譜與專案匯出流程。</span>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/graph" className="font-semibold text-[#2F6F5E] hover:underline">
            檢視 3D 理念圖譜 →
          </Link>
          <Link to="/projects" className="font-semibold text-[#1A1A18] hover:underline">
            管理本機專案庫 →
          </Link>
        </div>
      </section>
    </main>
  );
};

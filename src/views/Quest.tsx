import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Info,
  Layers,
  Target,
} from 'lucide-react';
import { useProjects } from '../context/ProjectContext';
import { resolveAssetUrl } from '../utils/assetUrl';
import type { QuestDefinition } from '../types';

export const Quest: React.FC = () => {
  const navigate = useNavigate();
  const { quests, createQuestProject } = useProjects();
  const [startingId, setStartingId] = useState<string | null>(null);

  const handleStartQuest = async (quest: QuestDefinition) => {
    setStartingId(quest.id);
    try {
      await createQuestProject(quest);
      navigate('/studio');
    } finally {
      setStartingId(null);
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-8 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF3E6] px-3 py-1 text-xs font-semibold text-[#B85719]">
            <Compass className="h-3.5 w-3.5" />
            <span>遊戲挑戰模式 Quest · 選用學習引導入口</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#1A1A18] sm:text-3xl">
            虛擬設計委託任務中心
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#52504A]">
            透過真實設計委託情境練習「依目標選色、兼顧 WCAG 2.2 可讀性、說清楚每個區塊的選色理由」。完成後可產出四維度回饋並直接轉成 3D 理念圖譜。
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3.5 py-2.5 text-xs text-[#52504A]">
          <Info className="h-4 w-4 shrink-0 text-[#2F6F5E]" />
          <span>遵循 R03 決策：專注學習與提案邏輯，不設排行榜或點數商城。</span>
        </div>
      </div>

      {/* Scoring Weight Legend */}
      <section className="mt-6 grid grid-cols-2 gap-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:grid-cols-4">
        {[
          { label: '任務限制符合度', weight: '30%', desc: '主色與飽和度貼合委託條件' },
          { label: '文字背景可讀性', weight: '25%', desc: 'WCAG 2.2 對比度 ≥ 4.5:1' },
          { label: '色彩角色完整度', weight: '20%', desc: '主色／輔色／點綴色邏輯' },
          { label: '理念完整度', weight: '25%', desc: '人類確認理由與對話追溯' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl bg-[#F8F7F4] p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1A1A18]">{item.label}</span>
              <span className="font-mono text-xs font-bold text-[#2F6F5E]">{item.weight}</span>
            </div>
            <p className="mt-1 text-[11px] text-[#62605A]">{item.desc}</p>
          </div>
        ))}
      </section>

      {/* Quest Cards */}
      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        {quests.map((quest) => (
          <article
            key={quest.id}
            className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-xs transition-all hover:border-[#2F6F5E]/50 hover:shadow-md"
          >
            <div className="relative aspect-video overflow-hidden bg-[#1A1A18]">
              <img
                src={resolveAssetUrl(quest.baseImageUrl)}
                alt={quest.title}
                className="h-full w-full object-cover transition-transform duration-500 hover:scale-103"
              />
              <div className="absolute top-3 left-3 flex items-center gap-2">
                <span className="rounded-full bg-white/92 px-2.5 py-1 text-[11px] font-semibold text-[#1A1A18] backdrop-blur-xs">
                  {quest.category}
                </span>
                <span className="rounded-full bg-[#2F6F5E]/92 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                  {quest.difficulty}
                </span>
              </div>
              <span className="absolute right-3 bottom-3 flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-[11px] text-white backdrop-blur-xs">
                <Clock className="h-3 w-3" />
                約 {quest.estimatedMinutes} 分鐘
              </span>
            </div>

            <div className="flex flex-1 flex-col justify-between p-6">
              <div>
                <p className="text-xs font-semibold text-[#C25E1E]">
                  委託客戶：{quest.clientName}
                </p>
                <h2 className="mt-1 text-xl font-bold text-[#1A1A18]">{quest.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#52504A]">{quest.clientBrief}</p>

                {/* Target Goal & Color Constraints */}
                <div className="mt-4 space-y-2.5 rounded-xl border border-[#ECEAE4] bg-[#FAF9F6] p-3.5 text-xs">
                  <div className="flex items-start gap-2">
                    <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2F6F5E]" />
                    <div>
                      <span className="font-semibold text-[#1A1A18]">氛圍目標：</span>
                      <span className="text-[#52504A]">{quest.clientGoal}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Award className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97736]" />
                    <div>
                      <span className="font-semibold text-[#1A1A18]">色彩與可讀性條件：</span>
                      <span className="text-[#52504A]">
                        {quest.constraints.preferredHueDescription}（文字對比度 ≥{' '}
                        {quest.constraints.minContrastRatio}:1）
                      </span>
                    </div>
                  </div>
                </div>

                {/* Target Blocks */}
                <div className="mt-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1A1A18]">
                    <Layers className="h-3.5 w-3.5 text-[#2F6F5E]" />
                    <span>需規劃之語意視覺區塊：</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {quest.targetBlocks.map((b) => (
                      <span
                        key={b.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2DFD7] bg-white px-2.5 py-1 text-xs text-[#3A3934]"
                        title={b.description}
                      >
                        <CheckCircle2 className="h-3 w-3 text-[#2F6F5E]" />
                        {b.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={startingId === quest.id}
                onClick={() => handleStartQuest(quest)}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1A1A18] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#2F6F5E] disabled:opacity-50"
              >
                <span>
                  {startingId === quest.id ? '正在建立任務專案…' : '承接委託並進入三欄式 Studio'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
};

import React from 'react';
import { Award, CheckCircle2, Info, Network, X } from 'lucide-react';
import type { QuestDefinition, QuestEvaluationScore } from '../types';

interface QuestEvaluationModalProps {
  quest: QuestDefinition;
  evaluation: QuestEvaluationScore;
  onClose: () => void;
  onGoToGraph: () => void;
}

export const QuestEvaluationModal: React.FC<QuestEvaluationModalProps> = ({
  quest,
  evaluation,
  onClose,
  onGoToGraph,
}) => {
  const dims = [
    {
      title: '任務限制符合度',
      weight: '30%',
      score: evaluation.dimensions.constraintMatch.score,
      feedback: evaluation.dimensions.constraintMatch.feedback,
      color: '#2F6F5E',
    },
    {
      title: '文字與背景可讀性（WCAG 2.2）',
      weight: '25%',
      score: evaluation.dimensions.readability.score,
      feedback: evaluation.dimensions.readability.feedback,
      color: '#3B6FD4',
    },
    {
      title: '色彩角色完整度',
      weight: '20%',
      score: evaluation.dimensions.roleCompleteness.score,
      feedback: evaluation.dimensions.roleCompleteness.feedback,
      color: '#D97736',
    },
    {
      title: '理念完整度與對話追溯',
      weight: '25%',
      score: evaluation.dimensions.rationaleIntegrity.score,
      feedback: evaluation.dimensions.rationaleIntegrity.feedback,
      color: '#7C4DFF',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quest-eval-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E6E3DC] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#ECEAE4] bg-[#FAF9F6] px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFF3E6] text-[#C25E1E]">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#C25E1E]">
                四維度任務回饋報告 · {quest.clientName}
              </p>
              <h2 id="quest-eval-title" className="text-lg font-bold text-[#1A1A18]">
                {quest.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#62605A] hover:bg-[#ECEAE4] hover:text-[#1A1A18]"
            aria-label="關閉視窗"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Score */}
        <div className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6E3DC] bg-[#F8F7F4] p-5">
            <div>
              <span className="text-xs font-medium text-[#62605A]">任務結構化指標綜合回饋</span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-4xl font-bold text-[#1A1A18]">
                  {evaluation.totalScore}
                </span>
                <span className="text-sm text-[#62605A]">/ 100（功能與脈絡完整度）</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 font-medium text-[#2F6F5E] ring-1 ring-[#D5E6DF]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                最高對比 {evaluation.dimensions.readability.bestContrast}:1
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 font-medium text-[#1A1A18] ring-1 ring-[#E6E3DC]">
                已定稿理由 {evaluation.dimensions.rationaleIntegrity.confirmedCount}/
                {evaluation.dimensions.rationaleIntegrity.totalCount}
              </span>
            </div>
          </div>

          {/* 4 Dimension Bars */}
          <div className="mt-5 space-y-4">
            {dims.map((d) => (
              <div key={d.title} className="rounded-xl border border-[#ECEAE4] p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#1A1A18]">{d.title}</span>
                    <span className="rounded bg-[#F4F2ED] px-1.5 py-0.5 font-mono text-[11px] text-[#62605A]">
                      權重 {d.weight}
                    </span>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#1A1A18]">
                    {d.score} 分
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#ECEAE4]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${d.score}%`, backgroundColor: d.color }}
                  />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#52504A]">{d.feedback}</p>
              </div>
            ))}
          </div>

          {/* Qualitative Disclaimer */}
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#DCE5F5] bg-[#F5F8FE] p-3.5 text-xs leading-relaxed text-[#2C4B82]">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{evaluation.qualitativeNote}</p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#ECEAE4] bg-[#FAF9F6] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#DDD9CE] bg-white px-4 py-2 text-xs font-semibold text-[#3A3934] hover:bg-[#F2F0EB]"
          >
            返回 Studio 繼續微調
          </button>
          <button
            type="button"
            onClick={onGoToGraph}
            className="flex items-center gap-1.5 rounded-xl bg-[#2F6F5E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#24594B]"
          >
            <Network className="h-4 w-4" />
            前往 3D 理念圖譜整理提案
          </button>
        </div>
      </div>
    </div>
  );
};

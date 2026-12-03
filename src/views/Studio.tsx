import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, FolderPlus, Sparkles } from 'lucide-react';
import { useProjects } from '../context/ProjectContext';
import { ChatPanel } from '../components/ChatPanel';
import { ImageCanvas } from '../components/ImageCanvas';
import { PropertySidebar } from '../components/PropertySidebar';
import { QuestEvaluationModal } from '../components/QuestEvaluationModal';
import { sendPaletteChat } from '../services/chatSession';
import { requestSemanticRecolor } from '../services/imageEditApi';
import { buildIdeaGraphFromPalette, extractHexMapFromGraph } from '../utils/graphSync';
import { evaluateQuestProject } from '../utils/wcag';
import type { ColorSwatch, PaletteProposal, QuestEvaluationScore } from '../types';

export const Studio: React.FC = () => {
  const navigate = useNavigate();
  const {
    activeProject,
    quests,
    backendHealth,
    updateActiveProject,
    createStudioProject,
  } = useProjects();

  const [sendingChat, setSendingChat] = useState(false);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [recoloring, setRecoloring] = useState(false);
  const [recolorError, setRecolorError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [evaluationModalData, setEvaluationModalData] = useState<QuestEvaluationScore | null>(null);

  const activeQuest = useMemo(
    () => quests.find((q) => q.id === activeProject?.questId),
    [quests, activeProject?.questId]
  );

  if (!activeProject) {
    return (
      <main className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-24 text-center">
        <Sparkles className="h-10 w-10 text-[#2F6F5E]" />
        <h1 className="mt-4 text-xl font-bold text-[#1A1A18]">尚無開啟中的創作專案</h1>
        <p className="mt-2 text-sm text-[#62605A]">
          請建立一個新的自由創作專案，或從 Quest 任務中心承接委託。
        </p>
        <button
          type="button"
          onClick={() => createStudioProject()}
          className="mt-5 rounded-xl bg-[#2F6F5E] px-5 py-2.5 text-sm font-semibold text-white"
        >
          建立新 Studio 專案
        </button>
      </main>
    );
  }

  const triggerSavedToast = () => {
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const handleSendMessage = async (text: string) => {
    setSendingChat(true);
    setChatNotice(null);
    const userMsgId = `msg_u_${Date.now()}`;
    const userMsg = {
      id: userMsgId,
      role: 'user' as const,
      content: text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...activeProject.messages, userMsg];
    await updateActiveProject((prev) => ({
      ...prev,
      messages: nextHistory,
    }));

    try {
      const lockedSwatches = activeProject.activePalette.filter((s) => s.locked);
      const response = await sendPaletteChat({
        message: text,
        history: nextHistory,
        lockedSwatches,
        currentPalette: activeProject.activePalette,
        mode: activeProject.mode,
        quest: activeQuest,
        imageDataUrl: activeProject.originalImageDataUrl?.startsWith('data:image/')
          ? activeProject.originalImageDataUrl
          : undefined,
      });

      if (response.notice) setChatNotice(response.notice);

      const assistantMsg = {
        id: response.messageId,
        role: 'assistant' as const,
        content: response.assistantMessage,
        timestamp: new Date().toISOString(),
        proposals: response.proposals,
        provider: response.provider,
        lockedSnapshot: lockedSwatches.map((s) => `${s.name} ${s.hex}`),
      };

      await updateActiveProject((prev) => ({
        ...prev,
        messages: [...prev.messages, assistantMsg],
      }));
      triggerSavedToast();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : '對話服務暫時無法使用';
      setChatNotice(errMsg);
    } finally {
      setSendingChat(false);
    }
  };

  const handleSelectProposal = async (proposal: PaletteProposal, messageId: string) => {
    const taggedSwatches = proposal.swatches.map((sw) => ({
      ...sw,
      sourceMessageId: sw.sourceMessageId || messageId,
    }));

    await updateActiveProject((prev) => {
      const nextGraph = buildIdeaGraphFromPalette({
        projectId: prev.id,
        mode: prev.mode,
        themeName: prev.name,
        clientGoal: prev.clientGoal,
        swatches: taggedSwatches,
        messages: prev.messages,
        activeImageVersionId: prev.activeImageVersionId,
      });

      return {
        ...prev,
        activePalette: taggedSwatches,
        activeProposalName: proposal.name,
        graph: nextGraph,
        isOutOfSync: Boolean(prev.editedImageDataUrl),
      };
    });
    triggerSavedToast();
  };

  const handleUpdateSwatch = async (swatchId: string, patch: Partial<ColorSwatch>) => {
    await updateActiveProject((prev) => {
      const nextPalette = prev.activePalette.map((s) =>
        s.id === swatchId ? { ...s, ...patch } : s
      );
      const nextGraph = buildIdeaGraphFromPalette({
        projectId: prev.id,
        mode: prev.mode,
        themeName: prev.name,
        clientGoal: prev.clientGoal,
        swatches: nextPalette,
        messages: prev.messages,
        activeImageVersionId: prev.activeImageVersionId,
      });
      const hexChanged = Boolean(patch.hex);
      return {
        ...prev,
        activePalette: nextPalette,
        graph: nextGraph,
        isOutOfSync: hexChanged && Boolean(prev.editedImageDataUrl) ? true : prev.isOutOfSync,
      };
    });
  };

  const handleConfirmAllReasons = async () => {
    await updateActiveProject((prev) => {
      const nextPalette = prev.activePalette.map((s) => ({
        ...s,
        status: 'CONFIRMED' as const,
      }));
      const nextGraph = buildIdeaGraphFromPalette({
        projectId: prev.id,
        mode: prev.mode,
        themeName: prev.name,
        clientGoal: prev.clientGoal,
        swatches: nextPalette,
        messages: prev.messages,
        activeImageVersionId: prev.activeImageVersionId,
      });
      return {
        ...prev,
        activePalette: nextPalette,
        graph: nextGraph,
      };
    });
    triggerSavedToast();
  };

  const handleUploadImage = async (dataUrl: string, fileName: string) => {
    setRecolorError(null);
    const versionId = `img_orig_${Date.now()}`;
    await updateActiveProject((prev) => ({
      ...prev,
      originalImageDataUrl: dataUrl,
      editedImageDataUrl: undefined,
      activeImageVersionId: versionId,
      imageVersions: [
        {
          id: versionId,
          createdAt: new Date().toISOString(),
          label: `原始上傳：${fileName}`,
          dataUrl,
          paletteHexes: prev.activePalette.map((s) => s.hex),
        },
        ...prev.imageVersions,
      ],
      isOutOfSync: false,
    }));
    triggerSavedToast();
  };

  const handleRunSemanticRecolor = async () => {
    if (!activeProject.originalImageDataUrl) return;
    setRecoloring(true);
    setRecolorError(null);

    try {
      const result = await requestSemanticRecolor({
        imageDataUrl: activeProject.originalImageDataUrl,
        palette: activeProject.activePalette,
        themeName: activeProject.name,
        instructions: activeProject.clientGoal,
        maxRetries: 2,
      });

      if (result.success && result.editedImageDataUrl) {
        const versionId = `img_edit_${Date.now()}`;
        await updateActiveProject((prev) => {
          const nextGraph = buildIdeaGraphFromPalette({
            projectId: prev.id,
            mode: prev.mode,
            themeName: prev.name,
            clientGoal: prev.clientGoal,
            swatches: prev.activePalette,
            messages: prev.messages,
            activeImageVersionId: versionId,
          });
          return {
            ...prev,
            editedImageDataUrl: result.editedImageDataUrl,
            activeImageVersionId: versionId,
            imageVersions: [
              {
                id: versionId,
                createdAt: new Date().toISOString(),
                label: `語意改色版本 #${prev.imageVersions.length + 1}`,
                dataUrl: result.editedImageDataUrl!,
                paletteHexes: prev.activePalette.map((s) => s.hex),
                promptUsed: result.promptUsed,
              },
              ...prev.imageVersions,
            ],
            imageEditLogs: [result.log, ...prev.imageEditLogs],
            graph: nextGraph,
            isOutOfSync: false,
            lastSyncedHexMap: extractHexMapFromGraph(nextGraph),
          };
        });
        triggerSavedToast();
      } else {
        // Retain original image and persist failure log safely (F02 AC)
        setRecolorError(result.errorMessage || '語意改色失敗，原圖已安全保留。');
        await updateActiveProject((prev) => ({
          ...prev,
          imageEditLogs: [result.log, ...prev.imageEditLogs],
        }));
      }
    } finally {
      setRecoloring(false);
    }
  };

  const handleSyncAndOpenGraph = async () => {
    await updateActiveProject((prev) => {
      const nextGraph = buildIdeaGraphFromPalette({
        projectId: prev.id,
        mode: prev.mode,
        themeName: prev.name,
        clientGoal: prev.clientGoal,
        swatches: prev.activePalette,
        messages: prev.messages,
        activeImageVersionId: prev.activeImageVersionId,
      });
      return {
        ...prev,
        graph: nextGraph,
        lastSyncedHexMap:
          Object.keys(prev.lastSyncedHexMap).length > 0
            ? prev.lastSyncedHexMap
            : extractHexMapFromGraph(nextGraph),
      };
    });
    navigate('/graph');
  };

  const handleOpenQuestEvaluation = async () => {
    if (!activeQuest) return;
    const score = evaluateQuestProject(
      activeQuest,
      activeProject.activePalette,
      activeProject.graph
    );
    await updateActiveProject((prev) => ({
      ...prev,
      evaluation: score,
    }));
    setEvaluationModalData(score);
  };

  return (
    <main className="mx-auto flex h-[calc(100vh-61px)] max-w-[1600px] flex-col px-3 py-3 lg:px-5">
      {/* Studio Sub-header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-white px-4 py-2">
        <div className="flex flex-1 items-center gap-2.5">
          <span
            className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
              activeProject.mode === 'QUEST'
                ? 'bg-[#FFF3E6] text-[#B85719]'
                : 'bg-[#EEF5F2] text-[#2F6F5E]'
            }`}
          >
            {activeProject.mode === 'QUEST' ? 'QUEST 任務模式' : 'STUDIO 自由創作'}
          </span>
          <input
            type="text"
            value={activeProject.name}
            onChange={(e) =>
              updateActiveProject((prev) => ({
                ...prev,
                name: e.target.value,
                graph: {
                  ...prev.graph,
                  theme: { ...prev.graph.theme, name: e.target.value },
                },
              }))
            }
            className="min-w-[180px] flex-1 bg-transparent text-sm font-bold text-[#1A1A18] outline-none focus:underline"
            aria-label="專案名稱"
          />
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          {savedToast && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF7F3] px-2.5 py-0.5 text-[11px] font-medium text-[#245A4C]">
              <Check className="h-3 w-3" />
              已自動儲存至 IndexedDB
            </span>
          )}
          <button
            type="button"
            onClick={() => createStudioProject()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDD9CE] bg-[#F8F7F4] px-2.5 py-1 text-xs font-medium text-[#3A3934] hover:bg-[#ECEAE4]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>新增空白創作</span>
          </button>
        </div>
      </div>

      {/* Three-Column Studio Layout (T01) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[360px_1fr_340px] xl:grid-cols-[390px_1fr_360px]">
        <div className="min-h-[420px] lg:min-h-0">
          <ChatPanel
            messages={activeProject.messages}
            activePalette={activeProject.activePalette}
            activeProposalName={activeProject.activeProposalName}
            quest={activeQuest}
            sending={sendingChat}
            notice={chatNotice}
            onSendMessage={handleSendMessage}
            onSelectProposal={handleSelectProposal}
          />
        </div>

        <div className="min-h-[420px] lg:min-h-0">
          <ImageCanvas
            projectName={activeProject.name}
            originalImage={activeProject.originalImageDataUrl}
            editedImage={activeProject.editedImageDataUrl}
            activePalette={activeProject.activePalette}
            isOutOfSync={activeProject.isOutOfSync}
            recoloring={recoloring}
            editLogs={activeProject.imageEditLogs}
            lastError={recolorError}
            geminiConfigured={backendHealth.geminiConfigured}
            onUploadImage={handleUploadImage}
            onRunSemanticRecolor={handleRunSemanticRecolor}
          />
        </div>

        <div className="min-h-[420px] lg:min-h-0">
          <PropertySidebar
            swatches={activeProject.activePalette}
            mode={activeProject.mode}
            onUpdateSwatch={handleUpdateSwatch}
            onConfirmAllReasons={handleConfirmAllReasons}
            onSyncAndOpenGraph={handleSyncAndOpenGraph}
            onOpenQuestEvaluation={activeQuest ? handleOpenQuestEvaluation : undefined}
          />
        </div>
      </div>

      {/* Quest 4-Dimension Feedback Modal */}
      {evaluationModalData && activeQuest && (
        <QuestEvaluationModal
          quest={activeQuest}
          evaluation={evaluationModalData}
          onClose={() => setEvaluationModalData(null)}
          onGoToGraph={() => {
            setEvaluationModalData(null);
            handleSyncAndOpenGraph();
          }}
        />
      )}
    </main>
  );
};

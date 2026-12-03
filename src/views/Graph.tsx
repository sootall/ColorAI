import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ListTree,
  MessageSquareQuote,
  Plus,
  Trash2,
  Undo2,
  ArrowUpRight,
} from 'lucide-react';
import { useProjects } from '../context/ProjectContext';
import { GraphViewer } from '../components/GraphViewer';
import type {
  ColorRole,
  GraphEdgeRelation,
  GraphNode,
  GraphNodeType,
  IdeaGraphData,
} from '../types';
import { computeGraphOutOfSync, sanitizeGraphIntegrity } from '../utils/graphSync';
import { isValidHex } from '../utils/wcag';

const NEXT_CHILD_CONFIG: Record<
  GraphNodeType,
  { childType: GraphNodeType; relation: GraphEdgeRelation; buttonLabel: string } | null
> = {
  THEME: { childType: 'BLOCK', relation: 'HAS_BLOCK', buttonLabel: '新增視覺區塊節點' },
  BLOCK: { childType: 'COLOR', relation: 'APPLIES_COLOR', buttonLabel: '新增色彩節點' },
  COLOR: { childType: 'REASON', relation: 'EXPRESSES_IDEA', buttonLabel: '新增設計理由節點' },
  REASON: { childType: 'EVIDENCE', relation: 'BASED_ON_DIALOGUE', buttonLabel: '新增對話依據節點' },
  EVIDENCE: null,
};

export const Graph: React.FC = () => {
  const { activeProject, updateActiveProject } = useProjects();
  const [viewMode, setViewMode] = useState<'3D' | '2D'>('3D');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('node_theme_root');
  const [undoStack, setUndoStack] = useState<IdeaGraphData[]>([]);
  const [hexDraft, setHexDraft] = useState<string>('');

  const graph = activeProject?.graph;

  const selectedNode = useMemo(() => {
    if (!graph || !selectedNodeId) return null;
    return graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [graph, selectedNodeId]);

  const linkedDialogue = useMemo(() => {
    if (!activeProject || !selectedNode?.messageId) return null;
    return activeProject.messages.find((m) => m.id === selectedNode.messageId) ?? null;
  }, [activeProject, selectedNode]);

  if (!activeProject || !graph) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-sm text-[#62605A]">請先從專案庫或 Studio 開啟一個專案以檢視理念圖譜。</p>
      </main>
    );
  }

  const pushUndoAndCommit = async (nextGraphRaw: IdeaGraphData, editedColorHex = false) => {
    const snapshot = JSON.parse(JSON.stringify(graph)) as IdeaGraphData;
    setUndoStack((prev) => [...prev.slice(-19), snapshot]);

    const cleanGraph = sanitizeGraphIntegrity(nextGraphRaw);
    const outOfSync =
      editedColorHex || computeGraphOutOfSync(cleanGraph, activeProject.lastSyncedHexMap);

    await updateActiveProject((prev) => ({
      ...prev,
      graph: cleanGraph,
      isOutOfSync: outOfSync,
    }));
  };

  const handleUndo = async () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));

    const cleanGraph = sanitizeGraphIntegrity(previous);
    const outOfSync = computeGraphOutOfSync(cleanGraph, activeProject.lastSyncedHexMap);

    await updateActiveProject((prev) => ({
      ...prev,
      graph: cleanGraph,
      isOutOfSync: outOfSync,
    }));

    if (selectedNodeId && !cleanGraph.nodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(cleanGraph.nodes[0]?.id ?? null);
    }
  };

  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    const found = graph.nodes.find((n) => n.id === nodeId);
    setHexDraft(found?.hex ?? '');
  };

  const handleUpdateSelectedNode = async (patch: Partial<GraphNode>, isHexChange = false) => {
    if (!selectedNode) return;
    const nextNodes = graph.nodes.map((n) =>
      n.id === selectedNode.id ? { ...n, ...patch } : n
    );
    await pushUndoAndCommit({ ...graph, nodes: nextNodes }, isHexChange);
  };

  const handleAddChildNode = async () => {
    if (!selectedNode) return;
    const cfg = NEXT_CHILD_CONFIG[selectedNode.type];
    if (!cfg) return;

    const newId = `node_${cfg.childType.toLowerCase()}_${Date.now()}`;
    const newNode: GraphNode =
      cfg.childType === 'BLOCK'
        ? { id: newId, type: 'BLOCK', label: '新視覺區塊' }
        : cfg.childType === 'COLOR'
          ? { id: newId, type: 'COLOR', label: '新增色彩', hex: '#5D7B6F', role: 'SECONDARY' }
          : cfg.childType === 'REASON'
            ? {
                id: newId,
                type: 'REASON',
                label: '補充設計選色理由',
                content: '補充設計選色理由（請編輯並確認定稿）',
                status: 'PENDING_CONFIRMATION',
              }
            : {
                id: newId,
                type: 'EVIDENCE',
                label: '手動補充對話依據',
                messageId: activeProject.messages[activeProject.messages.length - 1]?.id || 'msg_manual',
                quote: '由設計者於理念圖譜補充之決策依據',
                imageVersionId: activeProject.activeImageVersionId,
              };

    const nextGraph: IdeaGraphData = {
      ...graph,
      nodes: [...graph.nodes, newNode],
      edges: [
        ...graph.edges,
        { source: selectedNode.id, target: newId, relation: cfg.relation },
      ],
    };

    await pushUndoAndCommit(nextGraph, cfg.childType === 'COLOR');
    handleSelectNode(newId);
  };

  const handleDeleteSelectedNode = async () => {
    if (!selectedNode || selectedNode.type === 'THEME') return;

    // Collect descendant nodes so deleting a branch leaves zero orphan nodes
    const toRemove = new Set<string>([selectedNode.id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const e of graph.edges) {
        if (toRemove.has(e.source) && !toRemove.has(e.target)) {
          toRemove.add(e.target);
          grew = true;
        }
      }
    }

    const nextGraph: IdeaGraphData = {
      ...graph,
      nodes: graph.nodes.filter((n) => !toRemove.has(n.id)),
      edges: graph.edges.filter((e) => !toRemove.has(e.source) && !toRemove.has(e.target)),
    };

    await pushUndoAndCommit(nextGraph, false);
    setSelectedNodeId('node_theme_root');
  };

  const childCfg = selectedNode ? NEXT_CHILD_CONFIG[selectedNode.type] : null;
  const currentHexValue = hexDraft || selectedNode?.hex || '';
  const hexInvalid = selectedNode?.type === 'COLOR' && !isValidHex(currentHexValue);

  return (
    <main className="mx-auto flex h-[calc(100vh-61px)] max-w-[1600px] flex-col px-4 py-3 lg:px-6">
      {/* Top Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E3DC] bg-white px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-[#1A1A18]">
                可編輯設計理念圖譜 · {activeProject.name}
              </h1>
              <span className="rounded-full bg-[#F4F2ED] px-2 py-0.5 font-mono text-[10px] text-[#52504A]">
                {graph.nodes.length} 節點 / {graph.edges.length} 邊
              </span>
            </div>
            <p className="text-[11px] text-[#62605A]">
              主題 → 區塊 → 色彩 → 理由 → 對話依據（100% 雙向追溯，支援多步復原）
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3D / 2D Accessible Toggle (R05) */}
          <div
            className="inline-flex rounded-xl border border-[#DDD9CE] bg-[#F8F7F4] p-0.5"
            role="tablist"
            aria-label="圖譜視圖模式"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === '3D'}
              onClick={() => setViewMode('3D')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === '3D'
                  ? 'bg-[#1A1A18] text-white'
                  : 'text-[#52504A] hover:text-[#1A1A18]'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              3D 空間視圖
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === '2D'}
              onClick={() => setViewMode('2D')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === '2D'
                  ? 'bg-[#1A1A18] text-white'
                  : 'text-[#52504A] hover:text-[#1A1A18]'
              }`}
            >
              <ListTree className="h-3.5 w-3.5" />
              2D 無障礙清單
            </button>
          </div>

          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="flex items-center gap-1.5 rounded-xl border border-[#DDD9CE] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1A18] transition-colors hover:bg-[#F8F7F4] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            復原 Undo ({undoStack.length})
          </button>
        </div>
      </div>

      {/* Forced isOutOfSync Warning Banner (AGENTS.md 5.3 & F03 AC) */}
      {activeProject.isOutOfSync && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F2C7A4] bg-[#FFF5EC] px-4 py-2.5 text-xs text-[#A84E14]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>狀態警示（isOutOfSync: true）</strong>：您已於圖譜中修改色碼，但尚未套用至影像；請返回 Studio 執行全自動語意改色以維持圖文一致。
            </span>
          </div>
          <Link
            to="/studio"
            className="inline-flex items-center gap-1 rounded-lg bg-[#D97736] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#BF6226]"
          >
            <span>返回 Studio 同步改色</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Main Split: Graph Viewer + Node Inspector */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[1fr_360px]">
        <div className="min-h-[420px] lg:min-h-0">
          <GraphViewer
            graph={graph}
            viewMode={viewMode}
            selectedNodeId={selectedNodeId}
            onSelectNode={handleSelectNode}
          />
        </div>

        {/* Node Inspector & CRUD Panel */}
        <aside className="flex flex-col overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-xs">
          <div className="border-b border-[#ECEAE4] px-4 py-3">
            <h2 className="text-sm font-semibold text-[#1A1A18]">節點屬性與雙向追溯</h2>
            <p className="text-[11px] text-[#62605A]">
              點擊任一節點進行編輯、新增子節點或追溯對話證據
            </p>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {selectedNode ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-[#F4F2ED] px-2 py-1 font-mono text-[11px] font-semibold text-[#1A1A18]">
                    {selectedNode.type}
                  </span>
                  <span className="font-mono text-[10px] text-[#8C8980]">{selectedNode.id}</span>
                </div>

                {/* Label Editor */}
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#52504A]">節點標題 / 名稱</span>
                  <input
                    type="text"
                    value={selectedNode.label}
                    onChange={(e) => handleUpdateSelectedNode({ label: e.target.value })}
                    className="w-full rounded-xl border border-[#DFDCD4] bg-[#F8F7F4] px-3 py-2 text-xs font-medium text-[#1A1A18] outline-none focus:border-[#2F6F5E] focus:bg-white"
                  />
                </label>

                {/* COLOR Node Fields */}
                {selectedNode.type === 'COLOR' && (
                  <div className="space-y-3 rounded-xl border border-[#ECEAE4] bg-[#FAF9F6] p-3">
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        value={isValidHex(currentHexValue) ? currentHexValue : '#8FA38B'}
                        onChange={(e) => {
                          const upper = e.target.value.toUpperCase();
                          setHexDraft(upper);
                          handleUpdateSelectedNode({ hex: upper }, true);
                        }}
                        className="h-10 w-12 cursor-pointer rounded-lg border border-black/15"
                        aria-label="選擇節點色彩"
                      />
                      <div className="flex-1">
                        <span className="text-[11px] font-medium text-[#52504A]">
                          HEX 色碼（修改將觸發 isOutOfSync）
                        </span>
                        <input
                          type="text"
                          maxLength={7}
                          value={currentHexValue}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            setHexDraft(val);
                            if (isValidHex(val)) {
                              handleUpdateSelectedNode({ hex: val }, true);
                            }
                          }}
                          className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs uppercase outline-none ${
                            hexInvalid
                              ? 'border-red-400 bg-red-50 text-red-700'
                              : 'border-[#DFDCD4] bg-white text-[#1A1A18] focus:border-[#2F6F5E]'
                          }`}
                        />
                      </div>
                    </div>
                    {hexInvalid && (
                      <p className="text-[11px] text-red-600">
                        請輸入合法 6 位 HEX 色碼（格式：#RRGGBB）。
                      </p>
                    )}

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[#52504A]">色彩角色</span>
                      <select
                        value={selectedNode.role || 'SECONDARY'}
                        onChange={(e) =>
                          handleUpdateSelectedNode({ role: e.target.value as ColorRole })
                        }
                        className="w-full rounded-lg border border-[#DFDCD4] bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="PRIMARY">主色 PRIMARY</option>
                        <option value="SECONDARY">輔色 SECONDARY</option>
                        <option value="ACCENT">點綴 ACCENT</option>
                      </select>
                    </label>
                  </div>
                )}

                {/* REASON Node Fields */}
                {selectedNode.type === 'REASON' && (
                  <div className="space-y-3 rounded-xl border border-[#ECEAE4] bg-[#FAF9F6] p-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#52504A]">
                        完整設計理由（編輯保留原對話依據連結）
                      </span>
                      <textarea
                        rows={4}
                        value={selectedNode.content ?? selectedNode.label}
                        onChange={(e) =>
                          handleUpdateSelectedNode({
                            content: e.target.value,
                            label:
                              e.target.value.length > 24
                                ? `${e.target.value.slice(0, 24)}…`
                                : e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-[#DFDCD4] bg-white p-2.5 text-xs leading-relaxed text-[#1A1A18] outline-none focus:border-[#2F6F5E]"
                      />
                    </label>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#52504A]">確認狀態</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateSelectedNode({
                            status:
                              selectedNode.status === 'CONFIRMED'
                                ? 'PENDING_CONFIRMATION'
                                : 'CONFIRMED',
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          selectedNode.status === 'CONFIRMED'
                            ? 'bg-[#E6F4EE] text-[#245A4C]'
                            : 'bg-[#2F6F5E] text-white'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {selectedNode.status === 'CONFIRMED' ? '已確認定稿' : '點擊確認定稿'}
                      </button>
                    </div>
                  </div>
                )}

                {/* EVIDENCE Node Bidirectional Traceability */}
                {selectedNode.type === 'EVIDENCE' && (
                  <div className="space-y-2.5 rounded-xl border border-[#E2D9FA] bg-[#F8F5FF] p-3.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-[#5B35C9]">
                      <MessageSquareQuote className="h-4 w-4" />
                      <span>100% 雙向對話與版本追溯</span>
                    </div>
                    <p className="rounded-lg bg-white p-2.5 leading-relaxed text-[#262522] ring-1 ring-[#E9E2FB]">
                      「{selectedNode.quote || linkedDialogue?.content || '無引用文字'}」
                    </p>
                    <div className="space-y-1 font-mono text-[11px] text-[#52504A]">
                      <div>對話訊息 ID：{selectedNode.messageId || '未指定'}</div>
                      <div>
                        對應圖片版本：{selectedNode.imageVersionId || activeProject.activeImageVersionId || '純文字提案'}
                      </div>
                    </div>
                  </div>
                )}

                {/* CRUD Actions */}
                <div className="space-y-2 pt-2">
                  {childCfg && (
                    <button
                      type="button"
                      onClick={handleAddChildNode}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2F6F5E] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#24594B]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{childCfg.buttonLabel}</span>
                    </button>
                  )}

                  {selectedNode.type !== 'THEME' && (
                    <button
                      type="button"
                      onClick={handleDeleteSelectedNode}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#F3C5C5] bg-[#FEF4F4] px-3 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FDE6E6]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>刪除此節點分支（可復原）</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="py-10 text-center text-xs text-[#8C8980]">
                請於左側圖譜點擊任一節點開始檢視或編輯。
              </p>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph3D from '3d-force-graph';
import * as THREE from 'three';
import {
  CheckCircle2,
  ChevronRight,
  Clock3,
  MessageSquareQuote,
  RotateCcw,
} from 'lucide-react';
import type { GraphNode, GraphNodeType, IdeaGraphData } from '../types';

interface GraphViewerProps {
  graph: IdeaGraphData;
  viewMode: '3D' | '2D';
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

const NODE_TYPE_META: Record<
  GraphNodeType,
  { label: string; color: string; size: number; badgeClass: string }
> = {
  THEME: {
    label: '主題 Theme',
    color: '#1A1A18',
    size: 10,
    badgeClass: 'bg-[#1A1A18] text-white',
  },
  BLOCK: {
    label: '視覺區塊 Block',
    color: '#3B6FD4',
    size: 7.5,
    badgeClass: 'bg-[#EAF1FC] text-[#2652A8]',
  },
  COLOR: {
    label: '色彩 Color',
    color: '#2F6F5E',
    size: 8.5,
    badgeClass: 'bg-[#EEF5F2] text-[#245A4C]',
  },
  REASON: {
    label: '設計理由 Reason',
    color: '#D97736',
    size: 6.5,
    badgeClass: 'bg-[#FFF3E6] text-[#B85719]',
  },
  EVIDENCE: {
    label: '對話依據 Evidence',
    color: '#7C4DFF',
    size: 5.5,
    badgeClass: 'bg-[#F2ECFF] text-[#5B35C9]',
  },
};

function createTextSprite(text: string, bgColor = 'rgba(26, 26, 24, 0.84)'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontSize = 26;
  const paddingX = 18;
  const paddingY = 10;
  const display = text.length > 16 ? `${text.slice(0, 16)}…` : text;

  if (ctx) {
    ctx.font = `600 ${fontSize}px "Noto Sans TC", "Inter", sans-serif`;
    const metrics = ctx.measureText(display);
    canvas.width = Math.max(128, Math.ceil(metrics.width + paddingX * 2));
    canvas.height = fontSize + paddingY * 2 + 6;

    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(0, 0, canvas.width, canvas.height, 14);
    ctx.fill();

    ctx.font = `600 ${fontSize}px "Noto Sans TC", "Inter", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(display, canvas.width / 2, canvas.height / 2 + 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(canvas.width / 11, canvas.height / 11, 1);
  return sprite;
}

export const GraphViewer: React.FC<GraphViewerProps> = ({
  graph,
  viewMode,
  selectedNodeId,
  onSelectNode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fgRef = useRef<any>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const onSelectRef = useRef(onSelectNode);
  onSelectRef.current = onSelectNode;

  // Build adjacency for highlighted links & 2D tree view
  const childrenMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const edge of graph.edges) {
      const list = map.get(edge.source) ?? [];
      list.push(edge.target);
      map.set(edge.source, list);
    }
    return map;
  }, [graph.edges]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, GraphNode>();
    for (const n of graph.nodes) map.set(n.id, n);
    return map;
  }, [graph.nodes]);

  const neighborIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNodeId) return set;
    set.add(selectedNodeId);
    for (const e of graph.edges) {
      if (e.source === selectedNodeId) set.add(e.target);
      if (e.target === selectedNodeId) set.add(e.source);
    }
    return set;
  }, [graph.edges, selectedNodeId]);

  useEffect(() => {
    if (viewMode !== '3D' || !containerRef.current) return;

    const el = containerRef.current;
    setWebglError(null);

    try {
      const graphData = {
        nodes: graph.nodes.map((n) => ({ ...n })),
        links: graph.edges.map((e) => ({
          source: e.source,
          target: e.target,
          relation: e.relation,
        })),
      };

      const width = el.clientWidth || 720;
      const height = el.clientHeight || 540;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const instance = (ForceGraph3D as any)()(el)
        .width(width)
        .height(height)
        .backgroundColor('#18191C')
        .graphData(graphData)
        .nodeLabel((node: GraphNode) => {
          const meta = NODE_TYPE_META[node.type];
          return `<div style="padding:6px 10px;border-radius:8px;background:#1A1A18;color:#fff;font-size:12px;">
            <div style="opacity:.7;font-size:10px;">${meta.label}</div>
            <div style="font-weight:600;margin-top:2px;">${node.label}${node.hex ? ` (${node.hex})` : ''}</div>
          </div>`;
        })
        .nodeThreeObject((node: GraphNode) => {
          const group = new THREE.Group();
          const meta = NODE_TYPE_META[node.type];
          const isSelected = node.id === selectedNodeId;
          const isNeighbor = neighborIds.has(node.id);

          const sphereColor =
            node.type === 'COLOR' && node.hex ? node.hex : meta.color;
          const radius = isSelected ? meta.size * 1.3 : meta.size;

          const geometry = new THREE.SphereGeometry(radius, 24, 24);
          const material = new THREE.MeshStandardMaterial({
            color: sphereColor,
            roughness: 0.35,
            metalness: 0.1,
            emissive: isSelected ? new THREE.Color('#FFFFFF') : new THREE.Color(sphereColor),
            emissiveIntensity: isSelected ? 0.35 : isNeighbor ? 0.18 : 0.05,
          });
          const mesh = new THREE.Mesh(geometry, material);
          group.add(mesh);

          if (isSelected) {
            const ringGeo = new THREE.RingGeometry(radius + 2, radius + 3.4, 32);
            const ringMat = new THREE.MeshBasicMaterial({
              color: '#FFFFFF',
              side: THREE.DoubleSide,
            });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            group.add(ring);
          }

          const labelText =
            node.type === 'COLOR' && node.hex ? `${node.label} ${node.hex}` : node.label;
          const sprite = createTextSprite(
            labelText,
            isSelected ? 'rgba(47, 111, 94, 0.95)' : 'rgba(20, 21, 24, 0.78)'
          );
          sprite.position.set(0, radius + 8, 0);
          group.add(sprite);

          return group;
        })
        .linkDirectionalArrowLength(4)
        .linkDirectionalArrowRelPos(0.92)
        .linkWidth((link: { source: { id?: string } | string; target: { id?: string } | string }) => {
          const src = typeof link.source === 'string' ? link.source : link.source?.id;
          const tgt = typeof link.target === 'string' ? link.target : link.target?.id;
          if (selectedNodeId && (src === selectedNodeId || tgt === selectedNodeId)) return 2.4;
          return 1.1;
        })
        .linkColor((link: { source: { id?: string } | string; target: { id?: string } | string }) => {
          const src = typeof link.source === 'string' ? link.source : link.source?.id;
          const tgt = typeof link.target === 'string' ? link.target : link.target?.id;
          if (selectedNodeId && (src === selectedNodeId || tgt === selectedNodeId)) {
            return '#6EE7B7';
          }
          return 'rgba(255,255,255,0.28)';
        })
        .onNodeClick((node: GraphNode & { x?: number; y?: number; z?: number }) => {
          onSelectRef.current(node.id);
          if (
            typeof node.x === 'number' &&
            typeof node.y === 'number' &&
            typeof node.z === 'number'
          ) {
            const dist = 120;
            const hyp = Math.hypot(node.x, node.y, node.z) || 1;
            const ratio = 1 + dist / hyp;
            instance.cameraPosition(
              { x: node.x * ratio, y: node.y * ratio, z: node.z * ratio },
              { x: node.x, y: node.y, z: node.z },
              650
            );
          }
        });

      const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
      const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
      dirLight.position.set(120, 160, 140);
      instance.scene().add(ambientLight);
      instance.scene().add(dirLight);

      fgRef.current = instance;

      const resizeObserver = new ResizeObserver(() => {
        if (!el || !fgRef.current) return;
        fgRef.current.width(el.clientWidth || 720).height(el.clientHeight || 540);
      });
      resizeObserver.observe(el);

      return () => {
        resizeObserver.disconnect();
        if (fgRef.current && typeof fgRef.current._destructor === 'function') {
          fgRef.current._destructor();
        }
        el.innerHTML = '';
        fgRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? `3D WebGL 初始化受限（${err.message}），已自動建議切換至 2D 無障礙樹狀清單檢視。`
          : '無法初始化 3D 畫面，請切換至 2D 清單視圖。'
      );
    }
  }, [graph, viewMode, selectedNodeId, neighborIds]);

  const handleResetCamera = () => {
    if (fgRef.current && typeof fgRef.current.zoomToFit === 'function') {
      fgRef.current.zoomToFit(500, 40);
    }
  };

  // Recursive 2D accessible tree renderer (R05)
  const renderTreeBranch = (nodeId: string, depth: number, visited: Set<string>): React.ReactNode => {
    if (visited.has(nodeId)) return null;
    visited.add(nodeId);
    const node = nodeMap.get(nodeId);
    if (!node) return null;

    const meta = NODE_TYPE_META[node.type];
    const children = childrenMap.get(nodeId) ?? [];
    const isSelected = selectedNodeId === node.id;

    return (
      <li key={node.id} className="space-y-1.5">
        <button
          type="button"
          onClick={() => onSelectNode(node.id)}
          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all focus:ring-2 focus:ring-[#2F6F5E] focus:outline-none ${
            isSelected
              ? 'border-[#2F6F5E] bg-[#EEF7F3] shadow-2xs'
              : 'border-[#E6E3DC] bg-white hover:border-[#C5C0B4] hover:bg-[#FAF9F6]'
          }`}
          style={{ marginLeft: `${depth * 18}px`, width: `calc(100% - ${depth * 18}px)` }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {depth > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#9B978E]" />}
            {node.type === 'COLOR' && node.hex ? (
              <span
                className="h-5 w-5 shrink-0 rounded-md border border-black/15"
                style={{ backgroundColor: node.hex }}
              />
            ) : (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: meta.color }}
              />
            )}
            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
              {meta.label.split(' ')[0]}
            </span>
            <span className="truncate text-xs font-semibold text-[#1A1A18]">{node.label}</span>
            {node.hex && (
              <span className="shrink-0 font-mono text-[11px] text-[#52504A]">{node.hex}</span>
            )}
            {node.type === 'EVIDENCE' && node.quote && (
              <span className="hidden items-center gap-1 truncate text-[11px] text-[#62605A] sm:inline-flex">
                <MessageSquareQuote className="h-3 w-3 shrink-0 text-[#7C4DFF]" />「{node.quote}」
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {node.type === 'REASON' && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  node.status === 'CONFIRMED'
                    ? 'bg-[#E6F4EE] text-[#245A4C]'
                    : 'bg-[#FFF3E6] text-[#B85719]'
                }`}
              >
                {node.status === 'CONFIRMED' ? (
                  <>
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    已確認
                  </>
                ) : (
                  <>
                    <Clock3 className="h-2.5 w-2.5" />
                    待確認
                  </>
                )}
              </span>
            )}
            {node.messageId && (
              <span className="font-mono text-[10px] text-[#7C4DFF]">
                #{node.messageId.slice(-4)}
              </span>
            )}
          </div>
        </button>

        {children.length > 0 && (
          <ul className="space-y-1.5">
            {children.map((cid) => renderTreeBranch(cid, depth + 1, visited))}
          </ul>
        )}
      </li>
    );
  };

  if (viewMode === '2D' || webglError) {
    const incomingTargets = new Set(graph.edges.map((e) => e.target));
    const roots = graph.nodes.filter((n) => !incomingTargets.has(n.id));
    const visited = new Set<string>();

    return (
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#E6E3DC] bg-[#F8F7F4]">
        {webglError && (
          <div className="border-b border-[#F2C7A4] bg-[#FFF5EC] px-4 py-2 text-xs text-[#A84E14]">
            {webglError}
          </div>
        )}
        <div className="flex items-center justify-between border-b border-[#E6E3DC] bg-white px-4 py-2.5 text-xs">
          <span className="font-semibold text-[#1A1A18]">
            2D 無障礙樹狀清單視圖（支援鍵盤 Tab / Enter 巡覽・R05 規範）
          </span>
          <span className="font-mono text-[11px] text-[#62605A]">
            {graph.nodes.length} 節點 / {graph.edges.length} 關聯
          </span>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <ul className="space-y-2" role="tree" aria-label="設計理念樹狀清單">
            {(roots.length > 0 ? roots : graph.nodes.slice(0, 1)).map((root) =>
              renderTreeBranch(root.id, 0, visited)
            )}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[#2C2D33] bg-[#18191C]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Legend Overlay */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-1.5 rounded-xl bg-black/60 px-3 py-2 text-[11px] text-white backdrop-blur-md">
        {(Object.keys(NODE_TYPE_META) as GraphNodeType[]).map((type) => (
          <span key={type} className="flex items-center gap-1.5 pr-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: NODE_TYPE_META[type].color }}
            />
            {NODE_TYPE_META[type].label.split(' ')[0]}
          </span>
        ))}
      </div>

      {/* Controls Overlay */}
      <div className="absolute right-3 bottom-3 flex items-center gap-2">
        <span className="rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] text-white/80 backdrop-blur-md">
          左鍵旋轉 · 滾輪縮放 · 點擊節點聚焦與編輯
        </span>
        <button
          type="button"
          onClick={handleResetCamera}
          className="flex items-center gap-1 rounded-lg bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-[#1A1A18] shadow-xs transition-colors hover:bg-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          重設視角
        </button>
      </div>
    </div>
  );
};

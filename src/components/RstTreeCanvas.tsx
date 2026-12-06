import { useMemo, useState } from 'react';
import { ImageDown, Link2, Unlink } from 'lucide-react';
import type { RstNode, RstTree } from '../shared/types.ts';
import { downloadRstTreePng, downloadRstTreeSvg } from '../utils/treeExport.ts';

interface RstTreeCanvasProps {
  tree: RstTree;
  selectedNodeId: string | null;
  selectedLinkRoots: string[];
  onSelectNode: (nodeId: string) => void;
  onToggleLinkRoot: (rootId: string) => void;
  onUnlinkNode: (nodeId: string) => void;
}

interface PositionedNode {
  node: RstNode;
  x: number; // center x in px
  y: number; // top y in px
  depth: number;
}

const COL_WIDTH = 248;
const COL_GAP = 20;
const LEAF_TOP_PADDING = 24;
const LEVEL_HEIGHT = 96;
const NODE_BOX_HEIGHT = 56;

export function RstTreeCanvas({
  tree,
  selectedNodeId,
  selectedLinkRoots,
  onSelectNode,
  onToggleLinkRoot,
  onUnlinkNode,
}: RstTreeCanvasProps) {
  const [exportingPng, setExportingPng] = useState(false);

  const layout = useMemo(() => {
    const positions: Record<string, PositionedNode> = {};

    // Compute subtree height (max distance from leaves) for each node
    const getSubtreeHeight = (nodeId: string): number => {
      const node = tree.nodes[nodeId];
      if (!node || node.type === 'edu' || !node.children) return 0;
      return (
        1 +
        Math.max(
          getSubtreeHeight(node.children[0]),
          getSubtreeHeight(node.children[1]),
        )
      );
    };

    let maxDepth = 0;
    for (const rootId of tree.rootIds) {
      maxDepth = Math.max(maxDepth, getSubtreeHeight(rootId));
    }

    const totalCols = Math.max(1, tree.edus.length);
    const canvasWidth = Math.max(
      680,
      totalCols * COL_WIDTH + (totalCols + 1) * COL_GAP,
    );
    const treeAreaHeight = maxDepth * LEVEL_HEIGHT + LEAF_TOP_PADDING + 24;

    const getSpanCenterX = (start: number, end: number): number => {
      const leftCenter = COL_GAP + (start - 1) * (COL_WIDTH + COL_GAP) + COL_WIDTH / 2;
      const rightCenter = COL_GAP + (end - 1) * (COL_WIDTH + COL_GAP) + COL_WIDTH / 2;
      return (leftCenter + rightCenter) / 2;
    };

    const assignPositions = (nodeId: string) => {
      const node = tree.nodes[nodeId];
      if (!node) return;
      const heightFromLeaves = getSubtreeHeight(nodeId);
      const y = treeAreaHeight - heightFromLeaves * LEVEL_HEIGHT - NODE_BOX_HEIGHT;
      const x = getSpanCenterX(node.spanStart, node.spanEnd);
      positions[nodeId] = { node, x, y, depth: heightFromLeaves };
      if (node.type === 'relation' && node.children) {
        assignPositions(node.children[0]);
        assignPositions(node.children[1]);
      }
    };

    for (const rootId of tree.rootIds) {
      assignPositions(rootId);
    }

    return {
      positions,
      canvasWidth,
      treeAreaHeight,
      maxDepth,
    };
  }, [tree]);

  const hasUnlinkedRoots = tree.rootIds.length > 1;

  const handleDownloadPng = async () => {
    setExportingPng(true);
    try {
      await downloadRstTreePng(tree);
    } finally {
      setExportingPng(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Tree Canvas Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-slate-900">Tantra-Parser Tree</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{tree.edus.length} EDUs</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {tree.rootIds.length === 1
              ? 'Complete tree'
              : `${tree.rootIds.length} unlinked spans`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-indigo-700 inline-block" />
              Nucleus (N)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-amber-600 inline-block" />
              Satellite → Nucleus (S)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-teal-700 inline-block" />
              Multinuclear (N–N)
            </span>
          </div>
          <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
            <button
              type="button"
              onClick={() => downloadRstTreeSvg(tree)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImageDown className="w-3.5 h-3.5" />
              SVG
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              disabled={exportingPng}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImageDown className="w-3.5 h-3.5" />
              {exportingPng ? 'PNG...' : 'PNG'}
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Tree Viewport */}
      <div className="overflow-x-auto p-4 bg-slate-50/40">
        <div
          className="relative mx-auto"
          style={{ width: `${layout.canvasWidth}px` }}
        >
          {/* Hierarchical SVG Connectors + Relation Nodes */}
          {layout.maxDepth > 0 && (
            <div
              className="relative"
              style={{ height: `${layout.treeAreaHeight}px` }}
            >
              <svg
                width={layout.canvasWidth}
                height={layout.treeAreaHeight}
                className="absolute inset-0 pointer-events-none"
              >
                <defs>
                  <marker
                    id="rst-arrow-sat"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#b45309" />
                  </marker>
                </defs>

                {Object.values(layout.positions).map((pos) => {
                  if (pos.node.type !== 'relation' || !pos.node.children) return null;
                  const leftPos = layout.positions[pos.node.children[0]];
                  const rightPos = layout.positions[pos.node.children[1]];
                  if (!leftPos || !rightPos) return null;

                  const parentBottomY = pos.y + NODE_BOX_HEIGHT;
                  const leftTopY =
                    leftPos.node.type === 'edu'
                      ? layout.treeAreaHeight
                      : leftPos.y;
                  const rightTopY =
                    rightPos.node.type === 'edu'
                      ? layout.treeAreaHeight
                      : rightPos.y;

                  const midY = parentBottomY + 14;
                  const nuc = pos.node.nuclearity;

                  const renderBranch = (
                    childPos: PositionedNode,
                    childTopY: number,
                    role: 'N' | 'S',
                  ) => {
                    const isSatellite = role === 'S';
                    const isMulti = nuc === 'N-N';
                    const stroke = isMulti
                      ? '#0f766e'
                      : isSatellite
                        ? '#b45309'
                        : '#4338ca';
                    const strokeWidth = isSatellite ? 1.75 : 2.25;

                    // Orthogonal stepped path from parent bottom to child top
                    const d = `M ${pos.x} ${parentBottomY} L ${pos.x} ${midY} L ${childPos.x} ${midY} L ${childPos.x} ${childTopY}`;

                    return (
                      <g key={childPos.node.id}>
                        <path
                          d={d}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={strokeWidth}
                          strokeDasharray={isSatellite ? '4 3' : undefined}
                        />
                        {isSatellite && (
                          <line
                            x1={childPos.x}
                            y1={midY + 6}
                            x2={pos.x}
                            y2={midY + 6}
                            stroke="#b45309"
                            strokeWidth={1.5}
                            markerEnd="url(#rst-arrow-sat)"
                          />
                        )}
                      </g>
                    );
                  };

                  return (
                    <g key={pos.node.id}>
                      {renderBranch(
                        leftPos,
                        leftTopY,
                        pos.node.leftRole ?? (nuc === 'S-N' ? 'S' : 'N'),
                      )}
                      {renderBranch(
                        rightPos,
                        rightTopY,
                        pos.node.rightRole ?? (nuc === 'N-S' ? 'S' : 'N'),
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Positioned Interactive Relation Node Boxes */}
              {Object.values(layout.positions).map((pos) => {
                if (pos.node.type !== 'relation') return null;
                const isSelected = selectedNodeId === pos.node.id;
                const isRoot = tree.rootIds.includes(pos.node.id);
                const isLinkSelected = selectedLinkRoots.includes(pos.node.id);
                const shortLabel = (pos.node.relationLabel || 'Relation').split('(')[0].trim();
                const gloss = pos.node.relationLabel?.match(/\(([^)]+)\)/)?.[1] || '';

                return (
                  <div
                    key={pos.node.id}
                    style={{
                      left: `${pos.x - 108}px`,
                      top: `${pos.y}px`,
                      width: '216px',
                      height: `${NODE_BOX_HEIGHT}px`,
                    }}
                    className="absolute"
                  >
                    <div
                      onClick={() => onSelectNode(pos.node.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectNode(pos.node.id);
                        }
                      }}
                      className={`h-full w-full rounded-md border px-2.5 py-1.5 flex flex-col justify-between transition-colors cursor-pointer bg-white ${
                        isLinkSelected
                          ? 'border-indigo-700 ring-2 ring-indigo-200'
                          : isSelected
                            ? 'border-indigo-600 ring-2 ring-indigo-100'
                            : 'border-slate-300 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-mono text-slate-500 tabular-nums">
                          [{pos.node.spanStart}–{pos.node.spanEnd}] · {pos.node.nuclearity}
                        </span>
                        <div className="flex items-center gap-1">
                          {hasUnlinkedRoots && isRoot && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleLinkRoot(pos.node.id);
                              }}
                              title="Select span to link"
                              className={`p-0.5 rounded transition-colors cursor-pointer ${
                                isLinkSelected
                                  ? 'bg-indigo-700 text-white'
                                  : 'text-indigo-700 hover:bg-indigo-50'
                              }`}
                            >
                              <Link2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUnlinkNode(pos.node.id);
                            }}
                            title="Unlink relation node"
                            className="p-0.5 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {shortLabel}
                        {gloss && (
                          <span className="font-normal text-slate-500 ml-1">
                            ({gloss})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom Row: Leaf EDUs */}
          <div className="flex items-stretch" style={{ gap: `${COL_GAP}px`, paddingLeft: `${COL_GAP}px` }}>
            {tree.edus.map((edu) => {
              const leafNodeId = `node-edu-${edu.index}`;
              const isSelected = selectedNodeId === leafNodeId;
              const isRoot = tree.rootIds.includes(leafNodeId);
              const isLinkSelected = selectedLinkRoots.includes(leafNodeId);
              const leafNode = tree.nodes[leafNodeId];
              const displayTag = (
                leafNode?.relationLabel || edu.vakyaTagLabel || 'Unassigned'
              )
                .split('(')[0]
                .trim();

              return (
                <div
                  key={edu.id}
                  style={{ width: `${COL_WIDTH}px` }}
                  onClick={() => onSelectNode(leafNodeId)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectNode(leafNodeId);
                    }
                  }}
                  className={`shrink-0 rounded-md border p-3 bg-white flex flex-col justify-between transition-colors cursor-pointer ${
                    isLinkSelected
                      ? 'border-indigo-700 ring-2 ring-indigo-200'
                      : isSelected
                        ? 'border-indigo-600 ring-2 ring-indigo-100'
                        : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                      <span className="font-mono font-medium text-slate-700 tabular-nums">
                        EDU {edu.index}
                      </span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="truncate font-medium text-indigo-700">
                          {displayTag}
                        </span>
                        {hasUnlinkedRoots && isRoot && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleLinkRoot(leafNodeId);
                            }}
                            title="Select EDU to link with neighbor"
                            className={`p-1 rounded transition-colors cursor-pointer shrink-0 ${
                              isLinkSelected
                                ? 'bg-indigo-700 text-white'
                                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                            }`}
                          >
                            <Link2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="sanskrit-text text-[15px] text-slate-900 break-words">
                      {edu.text}
                    </p>
                  </div>

                  {edu.markersDetected.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500 truncate">
                      Markers: {edu.markersDetected.join(', ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

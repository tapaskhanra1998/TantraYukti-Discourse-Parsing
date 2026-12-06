import type { RstNode, RstTree } from '../shared/types.ts';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text: string, maxCharsPerLine: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface RenderedSvgResult {
  svg: string;
  width: number;
  height: number;
}

export function generateRstTreeSvg(tree: RstTree): RenderedSvgResult {
  const COL_WIDTH = 248;
  const COL_GAP = 20;
  const OUTER_PAD = 24;
  const HEADER_HEIGHT = 64;
  const LEVEL_HEIGHT = 96;
  const NODE_BOX_HEIGHT = 56;
  const LINE_HEIGHT = 21;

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
  const width = Math.max(
    740,
    OUTER_PAD * 2 + totalCols * COL_WIDTH + Math.max(0, totalCols - 1) * COL_GAP,
  );
  const treeAreaHeight = maxDepth > 0 ? maxDepth * LEVEL_HEIGHT + 32 : 16;

  // Wrap EDU texts and compute required leaf box height
  const wrappedEdus = tree.edus.map((edu) => {
    const lines = wrapText(edu.text, 24);
    const hasMarkers = edu.markersDetected.length > 0;
    return { edu, lines, hasMarkers };
  });

  const maxLines = wrappedEdus.reduce(
    (max, item) => Math.max(max, item.lines.length),
    2,
  );
  const leafHeight = Math.max(120, 56 + maxLines * LINE_HEIGHT + 28);
  const footerHeight = 36;
  const height =
    OUTER_PAD + HEADER_HEIGHT + treeAreaHeight + leafHeight + footerHeight + OUTER_PAD;

  const getSpanCenterX = (start: number, end: number): number => {
    const leftCenter =
      OUTER_PAD + (start - 1) * (COL_WIDTH + COL_GAP) + COL_WIDTH / 2;
    const rightCenter =
      OUTER_PAD + (end - 1) * (COL_WIDTH + COL_GAP) + COL_WIDTH / 2;
    return (leftCenter + rightCenter) / 2;
  };

  interface Pos {
    node: RstNode;
    x: number;
    y: number;
  }
  const positions: Record<string, Pos> = {};
  const treeBottomY = OUTER_PAD + HEADER_HEIGHT + treeAreaHeight;

  const assignPositions = (nodeId: string) => {
    const node = tree.nodes[nodeId];
    if (!node) return;
    const h = getSubtreeHeight(nodeId);
    const y = treeBottomY - h * LEVEL_HEIGHT - NODE_BOX_HEIGHT;
    const x = getSpanCenterX(node.spanStart, node.spanEnd);
    positions[nodeId] = { node, x, y };
    if (node.type === 'relation' && node.children) {
      assignPositions(node.children[0]);
      assignPositions(node.children[1]);
    }
  };

  for (const rootId of tree.rootIds) {
    assignPositions(rootId);
  }

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  );
  parts.push(`<defs>
    <marker id="sat-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#b45309" />
    </marker>
  </defs>`);
  parts.push(
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff" />`,
  );
  parts.push(
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="#e2e8f0" />`,
  );

  // Header
  const relCount = Object.values(tree.nodes).filter(
    (n) => n.type === 'relation',
  ).length;
  parts.push(
    `<text x="${OUTER_PAD}" y="${OUTER_PAD + 20}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="16" font-weight="700" fill="#0f172a">${escapeXml(tree.title || 'Tantra-Parser Tree')}</text>`,
  );
  parts.push(
    `<text x="${OUTER_PAD}" y="${OUTER_PAD + 40}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="12" fill="#475569">${tree.edus.length} EDUs · ${relCount} Tantra-Parser relations</text>`,
  );
  parts.push(
    `<line x1="${OUTER_PAD}" y1="${OUTER_PAD + HEADER_HEIGHT - 8}" x2="${width - OUTER_PAD}" y2="${OUTER_PAD + HEADER_HEIGHT - 8}" stroke="#e2e8f0" stroke-width="1" />`,
  );

  // Edges
  for (const pos of Object.values(positions)) {
    if (pos.node.type !== 'relation' || !pos.node.children) continue;
    const leftPos = positions[pos.node.children[0]];
    const rightPos = positions[pos.node.children[1]];
    if (!leftPos || !rightPos) continue;

    const parentBottomY = pos.y + NODE_BOX_HEIGHT;
    const leftTopY = leftPos.node.type === 'edu' ? treeBottomY : leftPos.y;
    const rightTopY = rightPos.node.type === 'edu' ? treeBottomY : rightPos.y;
    const midY = parentBottomY + 14;
    const nuc = pos.node.nuclearity;

    const drawBranch = (childPos: Pos, childTopY: number, role: 'N' | 'S') => {
      const isSat = role === 'S';
      const isMulti = nuc === 'N-N';
      const stroke = isMulti ? '#0f766e' : isSat ? '#b45309' : '#4338ca';
      const sw = isSat ? 1.75 : 2.25;
      const dash = isSat ? ' stroke-dasharray="4 3"' : '';
      const d = `M ${pos.x} ${parentBottomY} L ${pos.x} ${midY} L ${childPos.x} ${midY} L ${childPos.x} ${childTopY}`;
      parts.push(
        `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash} />`,
      );
      if (isSat) {
        parts.push(
          `<line x1="${childPos.x}" y1="${midY + 6}" x2="${pos.x}" y2="${midY + 6}" stroke="#b45309" stroke-width="1.5" marker-end="url(#sat-arrow)" />`,
        );
      }
    };

    drawBranch(leftPos, leftTopY, pos.node.leftRole ?? (nuc === 'S-N' ? 'S' : 'N'));
    drawBranch(
      rightPos,
      rightTopY,
      pos.node.rightRole ?? (nuc === 'N-S' ? 'S' : 'N'),
    );
  }

  // Relation Nodes
  for (const pos of Object.values(positions)) {
    if (pos.node.type !== 'relation') continue;
    const boxX = pos.x - 108;
    const boxY = pos.y;
    const shortLabel = (pos.node.relationLabel || 'Relation')
      .split('(')[0]
      .trim();
    const gloss = pos.node.relationLabel?.match(/\(([^)]+)\)/)?.[1] || '';
    const fullLabel = gloss ? `${shortLabel} (${gloss})` : shortLabel;
    const clippedLabel =
      fullLabel.length > 28 ? `${fullLabel.slice(0, 26)}…` : fullLabel;

    parts.push(
      `<rect x="${boxX}" y="${boxY}" width="216" height="${NODE_BOX_HEIGHT}" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.25" />`,
    );
    parts.push(
      `<text x="${boxX + 10}" y="${boxY + 19}" font-family="JetBrains Mono, monospace" font-size="11" fill="#64748b">[${pos.node.spanStart}–${pos.node.spanEnd}] · ${escapeXml(pos.node.nuclearity)}</text>`,
    );
    parts.push(
      `<text x="${boxX + 10}" y="${boxY + 40}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="12" font-weight="600" fill="#0f172a">${escapeXml(clippedLabel)}</text>`,
    );
  }

  // Leaf EDU Cards
  wrappedEdus.forEach(({ edu, lines, hasMarkers }, idx) => {
    const colX = OUTER_PAD + idx * (COL_WIDTH + COL_GAP);
    const colY = treeBottomY;
    const leafNode = tree.nodes[`node-edu-${edu.index}`];
    const tagShort = (
      leafNode?.relationLabel ||
      edu.vakyaTagLabel ||
      'Unassigned'
    )
      .split('(')[0]
      .trim();

    parts.push(
      `<rect x="${colX}" y="${colY}" width="${COL_WIDTH}" height="${leafHeight}" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.25" />`,
    );
    parts.push(
      `<text x="${colX + 12}" y="${colY + 21}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600" fill="#334155">EDU ${edu.index}</text>`,
    );
    parts.push(
      `<text x="${colX + COL_WIDTH - 12}" y="${colY + 21}" text-anchor="end" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="11" font-weight="600" fill="#4338ca">${escapeXml(tagShort.length > 20 ? `${tagShort.slice(0, 18)}…` : tagShort)}</text>`,
    );

    lines.forEach((line, lineIdx) => {
      parts.push(
        `<text x="${colX + 12}" y="${colY + 46 + lineIdx * LINE_HEIGHT}" font-family="Source Serif 4, Noto Serif Devanagari, Georgia, serif" font-size="14" fill="#0f172a">${escapeXml(line)}</text>`,
      );
    });

    if (hasMarkers) {
      const markerStr = `Markers: ${edu.markersDetected.join(', ')}`;
      parts.push(
        `<line x1="${colX + 12}" y1="${colY + leafHeight - 28}" x2="${colX + COL_WIDTH - 12}" y2="${colY + leafHeight - 28}" stroke="#f1f5f9" />`,
      );
      parts.push(
        `<text x="${colX + 12}" y="${colY + leafHeight - 11}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="11" fill="#64748b">${escapeXml(markerStr.length > 32 ? `${markerStr.slice(0, 30)}…` : markerStr)}</text>`,
      );
    }
  });

  // Footer Attribution
  parts.push(
    `<text x="${OUTER_PAD}" y="${height - OUTER_PAD}" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="11" fill="#64748b">Tantra-Parser · TantraYukti Discourse Graph</text>`,
  );
  parts.push(
    `<text x="${width - OUTER_PAD}" y="${height - OUTER_PAD}" text-anchor="end" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="11" font-weight="600" fill="#334155">Developed by Tapas Khanra</text>`,
  );

  parts.push(`</svg>`);
  return { svg: parts.join('\n'), width, height };
}

export function downloadRstTreeSvg(
  tree: RstTree,
  filename = 'tantra-parser-tree.svg',
): void {
  const { svg } = generateRstTreeSvg(tree);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadRstTreePng(
  tree: RstTree,
  filename = 'tantra-parser-tree.png',
): Promise<void> {
  const { svg, width, height } = generateRstTreeSvg(tree);
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to render tree PNG'));
      image.src = svgUrl;
    });

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');

    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png'),
    );
    if (!pngBlob) throw new Error('Failed to encode PNG');

    const pngUrl = URL.createObjectURL(pngBlob);
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(pngUrl);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

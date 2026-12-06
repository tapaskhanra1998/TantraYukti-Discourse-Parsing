import type {
  CorpusSentence,
  NuclearityPattern,
  RstEdu,
  RstNode,
  RstTree,
  TantraYuktiTag,
} from '../shared/types.ts';

export function segmentSanskritText(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Split on danda/double-danda/question mark/newline while keeping punctuation attached
  const rawChunks = normalized
    .split(/(?<=[।॥?!\n])\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return rawChunks.length > 0 ? rawChunks : [normalized];
}

export function createTreeFromEdus(
  inputs: Array<{
    text: string;
    vakyaTagId?: string;
    vakyaTagLabel?: string;
    markersDetected?: string[];
    sourceSentenceId?: string;
    notes?: string;
  }>,
  title = 'Sanskrit Discourse Analysis',
): RstTree {
  const edus: RstEdu[] = inputs.map((item, idx) => ({
    id: `edu-${idx + 1}`,
    index: idx + 1,
    text: item.text.trim(),
    vakyaTagId: item.vakyaTagId,
    vakyaTagLabel: item.vakyaTagLabel || 'Unassigned',
    markersDetected: item.markersDetected ?? [],
    sourceSentenceId: item.sourceSentenceId,
    notes: item.notes ?? '',
  }));

  const nodes: Record<string, RstNode> = {};
  const rootIds: string[] = [];

  for (const edu of edus) {
    const nodeId = `node-edu-${edu.index}`;
    nodes[nodeId] = {
      id: nodeId,
      type: 'edu',
      eduId: edu.id,
      spanStart: edu.index,
      spanEnd: edu.index,
      nuclearity: 'leaf',
      relationTagId: edu.vakyaTagId,
      relationLabel: edu.vakyaTagLabel,
    };
    rootIds.push(nodeId);
  }

  return { title, edus, nodes, rootIds };
}

export function buildTreeFromCorpusSentences(
  sentences: CorpusSentence[],
  tags: TantraYuktiTag[],
  title: string,
): RstTree {
  const findTag = (label: string) => {
    const lower = label.toLowerCase();
    return tags.find(
      (t) =>
        lower.includes(t.sanskrit.toLowerCase()) ||
        lower.includes(t.iast.toLowerCase()) ||
        t.sanskrit.toLowerCase().includes(lower.split(' ')[0]),
    );
  };

  let tree = createTreeFromEdus(
    sentences.map((s) => {
      const firstTag = s.tantrayuktiTags[0] || '';
      const matched = firstTag ? findTag(firstTag) : undefined;
      return {
        text: s.text,
        vakyaTagId: matched?.id,
        vakyaTagLabel: matched
          ? `${matched.sanskrit} (${matched.english})`
          : firstTag || 'Unassigned',
        sourceSentenceId: s.id,
        notes: s.mimamsaTags.length > 0 ? `Mīmāṃsā: ${s.mimamsaTags.join(', ')}` : '',
      };
    }),
    title,
  );

  // Pre-link adjacent corpus sentences if they share an explicit [smb] relation
  const idToIndex = new Map<string, number>();
  sentences.forEach((s, idx) => idToIndex.set(s.id, idx + 1));

  for (const s of sentences) {
    for (const smb of s.sambandhaLinks) {
      const srcIdx = idToIndex.get(smb.srcId);
      const tgtIdx = idToIndex.get(smb.targetId);
      if (!srcIdx || !tgtIdx || srcIdx === tgtIdx) continue;
      const minSpan = Math.min(srcIdx, tgtIdx);
      const maxSpan = Math.max(srcIdx, tgtIdx);

      const leftRoot = tree.rootIds
        .map((id) => tree.nodes[id])
        .find((n) => n && n.spanEnd === minSpan);
      const rightRoot = tree.rootIds
        .map((id) => tree.nodes[id])
        .find((n) => n && n.spanStart === maxSpan);

      if (leftRoot && rightRoot && leftRoot.spanEnd + 1 === rightRoot.spanStart) {
        const relText =
          smb.tantrayuktiSambandha || smb.nyayaSambandha || 'समुच्चय (Collection)';
        const matched = findTag(relText);
        const nuc: NuclearityPattern =
          srcIdx < tgtIdx ? 'S-N' : 'N-S';
        tree = linkAdjacentRoots(
          tree,
          leftRoot.id,
          rightRoot.id,
          nuc,
          matched?.id,
          matched ? `${matched.sanskrit} (${matched.english})` : relText,
          smb.srcPhrase && smb.targetPhrase
            ? `Corpus link: "${smb.srcPhrase}" → "${smb.targetPhrase}"`
            : 'Pre-linked from corpus [smb] annotation',
        );
      }
    }
  }

  return tree;
}

export function linkAdjacentRoots(
  tree: RstTree,
  firstRootId: string,
  secondRootId: string,
  nuclearity: NuclearityPattern,
  relationTagId: string | undefined,
  relationLabel: string,
  rationale = '',
): RstTree {
  const n1 = tree.nodes[firstRootId];
  const n2 = tree.nodes[secondRootId];
  if (!n1 || !n2) return tree;

  const [left, right] = n1.spanStart < n2.spanStart ? [n1, n2] : [n2, n1];
  if (left.spanEnd + 1 !== right.spanStart) {
    return tree;
  }

  const nextIdNum =
    Object.keys(tree.nodes)
      .filter((k) => k.startsWith('node-rel-'))
      .reduce((max, k) => {
        const num = Number(k.replace('node-rel-', ''));
        return Number.isFinite(num) && num > max ? num : max;
      }, 0) + 1;

  const newNodeId = `node-rel-${nextIdNum}`;
  const newNode: RstNode = {
    id: newNodeId,
    type: 'relation',
    spanStart: left.spanStart,
    spanEnd: right.spanEnd,
    relationTagId,
    relationLabel,
    nuclearity,
    leftRole: nuclearity === 'S-N' ? 'S' : 'N',
    rightRole: nuclearity === 'N-S' ? 'S' : 'N',
    children: [left.id, right.id],
    rationale,
  };

  const nextNodes = { ...tree.nodes, [newNodeId]: newNode };
  const nextRootIds = tree.rootIds
    .filter((id) => id !== left.id && id !== right.id)
    .concat(newNodeId)
    .sort((a, b) => nextNodes[a].spanStart - nextNodes[b].spanStart);

  return {
    ...tree,
    nodes: nextNodes,
    rootIds: nextRootIds,
  };
}

export function unlinkRelationNode(tree: RstTree, targetNodeId: string): RstTree {
  const target = tree.nodes[targetNodeId];
  if (!target || target.type !== 'relation' || !target.children) return tree;

  // Find all ancestor relation nodes that contain targetNodeId and remove them too
  const toRemove = new Set<string>([targetNodeId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of Object.values(tree.nodes)) {
      if (
        node.type === 'relation' &&
        node.children &&
        !toRemove.has(node.id) &&
        (toRemove.has(node.children[0]) || toRemove.has(node.children[1]))
      ) {
        toRemove.add(node.id);
        changed = true;
      }
    }
  }

  const nextNodes: Record<string, RstNode> = {};
  for (const [id, node] of Object.entries(tree.nodes)) {
    if (!toRemove.has(id)) {
      nextNodes[id] = node;
    }
  }

  // Recompute rootIds as nodes in nextNodes that are not children of any remaining relation node
  const childSet = new Set<string>();
  for (const node of Object.values(nextNodes)) {
    if (node.type === 'relation' && node.children) {
      childSet.add(node.children[0]);
      childSet.add(node.children[1]);
    }
  }

  const nextRootIds = Object.values(nextNodes)
    .filter((n) => !childSet.has(n.id))
    .sort((a, b) => a.spanStart - b.spanStart)
    .map((n) => n.id);

  return {
    ...tree,
    nodes: nextNodes,
    rootIds: nextRootIds,
  };
}

export function exportTreeToIkml(tree: RstTree): string {
  const lines: string[] = [];
  lines.push(`[grantha id=l.rst.export rel_id=Export]`);
  lines.push(`  [.title] ${tree.title}`);

  for (const edu of tree.edus) {
    const vaId = edu.sourceSentenceId || `l.rst.export.v-${edu.index}`;
    lines.push(`  [va id=${vaId} rel_id=${edu.index}] ${edu.text}`);
    lines.push(`    [.src] manual`);
    if (edu.vakyaTagLabel && edu.vakyaTagLabel !== 'Unassigned') {
      lines.push(`    [tantrayukti id=${vaId}.1 rel_id=1]`);
      lines.push(`      [.vakya] ${edu.vakyaTagLabel}`);
    }
    if (edu.markersDetected.length > 0) {
      lines.push(`    [.markers] ${edu.markersDetected.join(', ')}`);
    }
    if (edu.notes) {
      lines.push(`    [.notes] ${edu.notes}`);
    }
  }

  let relIdx = 1;
  for (const node of Object.values(tree.nodes)) {
    if (node.type === 'relation' && node.children) {
      const left = tree.nodes[node.children[0]];
      const right = tree.nodes[node.children[1]];
      if (!left || !right) continue;
      const smbId = `l.rst.export.r-${relIdx}`;
      lines.push(`  [smb id=${smbId} rel_id=${relIdx}]`);
      lines.push(`    [.srcid] span:${left.spanStart}-${left.spanEnd}`);
      lines.push(`    [.targetid] span:${right.spanStart}-${right.spanEnd}`);
      lines.push(`    [.nuclearity] ${node.nuclearity}`);
      lines.push(`    [tantrayukti id=${smbId}.1 rel_id=1]`);
      lines.push(`      [.sambandha] ${node.relationLabel || 'Unassigned'}`);
      if (node.rationale) {
        lines.push(`    [.rationale] ${node.rationale}`);
      }
      relIdx += 1;
    }
  }

  return lines.join('\n');
}

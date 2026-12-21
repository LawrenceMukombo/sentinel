import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FilePlus2,
  Link2,
  Lock,
  Move,
  Network,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { evaluateCaseAccess } from '../services/policyEngine';
import { Card } from '../components/ui/Card';
import { MaskedField } from '../components/ui/MaskedField';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { SubjectPortrait } from '../components/ui/SubjectPortrait';
import { priorityTone, sensitivityTone, StatusChip, verificationTone } from '../components/ui/StatusChip';
import type { IntelligenceNote } from '../types/sentinel';

interface GraphNode {
  id: string;
  label: string;
  sublabel: string;
  kind: 'Case' | 'Person' | 'Asset' | 'Identifier' | 'Evidence';
  x: number;
  y: number;
  color: string;
  analystNote?: string;
  targetView?: 'case-workspace' | 'subjects' | 'evidence';
  targetId?: string;
}

interface GraphEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  dashed?: boolean;
}

const RELATIONSHIP_PRESETS = [
  'Suspect',
  'Person of Interest',
  'Complainant',
  'Witness',
  'Co-Accused / Associate',
  'Financial Beneficiary',
  'Shared Phone / Device',
  'Vehicle Owner / Driver',
  'Seized Exhibit',
  'Linked Case',
  'Travel / Border Link',
  'Unverified Association',
];

const NODE_COLORS: Record<GraphNode['kind'], string> = {
  Case: '#0f2744',
  Person: '#0b6e82',
  Asset: '#475569',
  Evidence: '#166534',
  Identifier: '#b45309',
};

export const LinkAnalysisView: React.FC = () => {
  const {
    cases,
    subjects,
    evidence,
    intelligenceNotes,
    addIntelligenceNote,
    currentUser,
    breakGlassGrants,
    setSelectedCaseId,
    setSelectedSubjectId,
    setSelectedEvidenceId,
    setActiveView,
    logAuditEvent,
  } = useSentinel();

  const [selectedCaseFilter, setSelectedCaseFilter] = useState<string>('ALL');

  // Interactive editable board state
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  // Dragging node state
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);

  // Dragging/drawing connector state
  const [connectMode, setConnectMode] = useState<boolean>(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [dragLineCursor, setDragLineCursor] = useState<{ x: number; y: number } | null>(null);

  // Add Node inline form
  const [showAddNode, setShowAddNode] = useState<boolean>(false);
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeSublabel, setNewNodeSublabel] = useState('');
  const [newNodeKind, setNewNodeKind] = useState<GraphNode['kind']>('Person');
  const [newNodeNote, setNewNodeNote] = useState('');

  // Inline Node / Edge editor state
  const [editNodeLabel, setEditNodeLabel] = useState('');
  const [editNodeSublabel, setEditNodeSublabel] = useState('');
  const [editNodeNote, setEditNodeNote] = useState('');

  const [editEdgeLabel, setEditEdgeLabel] = useState('');
  const [editEdgeFrom, setEditEdgeFrom] = useState('');
  const [editEdgeTo, setEditEdgeTo] = useState('');
  const [editEdgeDashed, setEditEdgeDashed] = useState(false);

  // 5x5x5 Intelligence Note composer state
  const [noteCaseRef, setNoteCaseRef] = useState<string>(cases[0]?.caseRef ?? '');
  const [sourceEval, setSourceEval] = useState<IntelligenceNote['sourceEvaluation']>('B - Mostly Reliable');
  const [intelEval, setIntelEval] = useState<IntelligenceNote['intelEvaluation']>('2 - Known Indirectly (Corroborated)');
  const [handlingCode, setHandlingCode] = useState<IntelligenceNote['handlingCode']>('H2 - Restricted to Case Team');
  const [summary, setSummary] = useState('');
  const [assessment, setAssessment] = useState('');

  const canRevealFields = currentUser.role !== 'system_admin' && currentUser.clearance !== 'standard';

  const entitledCases = useMemo(
    () =>
      cases.filter((c) => {
        const access = evaluateCaseAccess(currentUser, c, breakGlassGrants);
        return access.canViewRecord && access.canViewNarrative;
      }),
    [cases, currentUser, breakGlassGrants]
  );

  const buildInitialGraph = useMemo(() => {
    const activeCases =
      selectedCaseFilter === 'ALL'
        ? entitledCases.slice(0, 3)
        : entitledCases.filter((c) => c.id === selectedCaseFilter);

    const nodeList: GraphNode[] = [];
    const edgeList: GraphEdge[] = [];
    const addedIds = new Set<string>();

    // Spacious coordinates in 920x480 viewBox to avoid overlapping
    const caseXPositions = activeCases.length === 1 ? [460] : activeCases.length === 2 ? [270, 650] : [190, 470, 750];

    activeCases.forEach((c, cIdx) => {
      const cx = caseXPositions[cIdx] ?? 460;
      const cy = 80;
      const cid = `case:${c.id}`;
      addedIds.add(cid);
      nodeList.push({
        id: cid,
        label: c.caseRef,
        sublabel: c.template,
        kind: 'Case',
        x: cx,
        y: cy,
        color: NODE_COLORS.Case,
        targetView: 'case-workspace',
        targetId: c.id,
      });

      const caseSubjects = subjects.filter((s) => s.participations.some((p) => p.caseId === c.id));
      caseSubjects.forEach((s, sIdx) => {
        const sid = `sub:${s.id}`;
        if (!addedIds.has(sid)) {
          addedIds.add(sid);
          const spacing = 165;
          const offset = (sIdx - (caseSubjects.length - 1) / 2) * spacing;
          nodeList.push({
            id: sid,
            label: s.displayName,
            sublabel: s.entityRef,
            kind: s.entityType === 'Person' ? 'Person' : 'Asset',
            x: Math.max(95, Math.min(825, cx + offset)),
            y: 235 + (sIdx % 2 === 1 ? 28 : 0),
            color: s.entityType === 'Person' ? NODE_COLORS.Person : NODE_COLORS.Asset,
            targetView: 'subjects',
            targetId: s.id,
          });
        }
        const role = s.participations.find((p) => p.caseId === c.id)?.role ?? 'Linked';
        edgeList.push({
          id: `edge-${cid}-${sid}`,
          from: cid,
          to: sid,
          label: role,
        });
      });

      const caseEvd = evidence.filter((e) => e.caseId === c.id);
      caseEvd.forEach((e, eIdx) => {
        const eid = `evd:${e.id}`;
        if (!addedIds.has(eid)) {
          addedIds.add(eid);
          nodeList.push({
            id: eid,
            label: e.evidenceRef,
            sublabel: `${e.kind} Exhibit`,
            kind: 'Evidence',
            x: Math.max(95, Math.min(825, cx + (eIdx === 0 ? -75 : 75))),
            y: 400,
            color: NODE_COLORS.Evidence,
            targetView: 'evidence',
            targetId: e.id,
          });
        }
        edgeList.push({
          id: `edge-${cid}-${eid}`,
          from: cid,
          to: eid,
          label: 'Seized Exhibit',
          dashed: true,
        });
      });
    });

    // Discover shared phone identifiers across plotted subjects
    const phoneToSubjects = new Map<string, string[]>();
    subjects.forEach((s) => {
      if (!addedIds.has(`sub:${s.id}`)) return;
      if (s.identifiers.phoneNumber) {
        const list = phoneToSubjects.get(s.identifiers.phoneNumber) ?? [];
        list.push(`sub:${s.id}`);
        phoneToSubjects.set(s.identifiers.phoneNumber, list);
      }
    });

    let idIdx = 0;
    phoneToSubjects.forEach((subIds, phone) => {
      if (subIds.length >= 2) {
        const iid = `ident:phone:${idIdx++}`;
        const masked = `••• ••• ${phone.slice(-4)}`;
        nodeList.push({
          id: iid,
          label: `Shared Phone ${masked}`,
          sublabel: 'Cross-Entity Link',
          kind: 'Identifier',
          x: 340,
          y: 400,
          color: NODE_COLORS.Identifier,
          analystNote: 'Automatically discovered shared telecommunications identifier across multiple subject records.',
        });
        subIds.forEach((sid) => {
          edgeList.push({
            id: `edge-${sid}-${iid}`,
            from: sid,
            to: iid,
            label: 'Shared Phone / Device',
            dashed: true,
          });
        });
      }
    });

    return { nodeList, edgeList };
  }, [entitledCases, selectedCaseFilter, subjects, evidence]);

  // Initialize board when scope filter changes
  useEffect(() => {
    setNodes(buildInitialGraph.nodeList);
    setEdges(buildInitialGraph.edgeList);
    setSelectedNodeId(buildInitialGraph.nodeList[0]?.id ?? null);
    setSelectedEdgeId(null);
    setConnectSourceId(null);
  }, [buildInitialGraph]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) ?? null;

  // Sync edit inputs when selection changes
  useEffect(() => {
    if (selectedNode) {
      setEditNodeLabel(selectedNode.label);
      setEditNodeSublabel(selectedNode.sublabel);
      setEditNodeNote(selectedNode.analystNote ?? '');
    }
  }, [selectedNode]);

  useEffect(() => {
    if (selectedEdge) {
      setEditEdgeLabel(selectedEdge.label);
      setEditEdgeFrom(selectedEdge.from);
      setEditEdgeTo(selectedEdge.to);
      setEditEdgeDashed(Boolean(selectedEdge.dashed));
    }
  }, [selectedEdge]);

  // Convert client pointer position to SVG viewBox coordinates
  const getSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 920;
    const y = ((clientY - rect.top) / rect.height) * 480;
    return {
      x: Math.max(45, Math.min(875, Math.round(x))),
      y: Math.max(35, Math.min(445, Math.round(y))),
    };
  };

  const handleNodePointerDown = (e: React.PointerEvent, nodeId: string) => {
    e.stopPropagation();

    // If in Connect Mode, link source -> target
    if (connectMode) {
      if (!connectSourceId) {
        setConnectSourceId(nodeId);
        const src = nodes.find((n) => n.id === nodeId);
        if (src) setDragLineCursor({ x: src.x, y: src.y });
      } else if (connectSourceId !== nodeId) {
        const newEdgeId = `edge-custom-${Date.now()}`;
        const newEdge: GraphEdge = {
          id: newEdgeId,
          from: connectSourceId,
          to: nodeId,
          label: 'Associate',
          dashed: false,
        };
        setEdges((prev) => [...prev, newEdge]);
        setSelectedEdgeId(newEdgeId);
        setSelectedNodeId(null);
        setConnectSourceId(null);
        setDragLineCursor(null);
        setConnectMode(false);
        logAuditEvent({
          action: 'INTEL_NOTE_CREATED',
          recordType: 'Intelligence',
          recordRef: newEdgeId,
          purpose: 'Analyst added link-analysis relationship connector',
          outcome: 'Completed',
          details: `Created connector (${newEdge.label}) between ${connectSourceId} and ${nodeId}.`,
        });
      }
      return;
    }

    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
    setDraggingNodeId(nodeId);
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  const handleSvgPointerMove = (e: React.PointerEvent) => {
    if (draggingNodeId) {
      const { x, y } = getSvgCoords(e.clientX, e.clientY);
      setNodes((prev) => prev.map((n) => (n.id === draggingNodeId ? { ...n, x, y } : n)));
    } else if (connectMode && connectSourceId) {
      setDragLineCursor(getSvgCoords(e.clientX, e.clientY));
    }
  };

  const handleSvgPointerUp = () => {
    setDraggingNodeId(null);
  };

  const handleAddCustomNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNodeLabel.trim()) return;
    const id = `custom:${Date.now()}`;
    const created: GraphNode = {
      id,
      label: newNodeLabel.trim(),
      sublabel: newNodeSublabel.trim() || `Analyst ${newNodeKind}`,
      kind: newNodeKind,
      x: 460 + Math.round((Math.random() - 0.5) * 140),
      y: 240 + Math.round((Math.random() - 0.5) * 80),
      color: NODE_COLORS[newNodeKind],
      analystNote: newNodeNote.trim() || undefined,
    };
    setNodes((prev) => [...prev, created]);
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
    setNewNodeLabel('');
    setNewNodeSublabel('');
    setNewNodeNote('');
    setShowAddNode(false);
    logAuditEvent({
      action: 'INTEL_NOTE_CREATED',
      recordType: 'Intelligence',
      recordRef: id,
      purpose: 'Added analytical entity node to link chart',
      outcome: 'Completed',
      details: `Added ${created.kind} node "${created.label}" to link analysis board.`,
    });
  };

  const handleSaveNodeEdits = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode || !editNodeLabel.trim()) return;
    setNodes((prev) =>
      prev.map((n) =>
        n.id === selectedNode.id
          ? {
              ...n,
              label: editNodeLabel.trim(),
              sublabel: editNodeSublabel.trim() || n.sublabel,
              analystNote: editNodeNote.trim() || undefined,
            }
          : n
      )
    );
    logAuditEvent({
      action: 'INTEL_NOTE_CREATED',
      recordType: 'Intelligence',
      recordRef: selectedNode.sublabel,
      purpose: 'Updated link analysis node details',
      outcome: 'Completed',
      details: `Updated board node "${editNodeLabel.trim()}" (${selectedNode.id}).`,
    });
  };

  const handleDeleteNode = (nodeId: string) => {
    const target = nodes.find((n) => n.id === nodeId);
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((ed) => ed.from !== nodeId && ed.to !== nodeId));
    setSelectedNodeId(null);
    if (target) {
      logAuditEvent({
        action: 'INTEL_NOTE_CREATED',
        recordType: 'Intelligence',
        recordRef: target.sublabel,
        purpose: 'Removed node from analytical link board (underlying record preserved)',
        outcome: 'Completed',
        details: `Removed node "${target.label}" and its chart connectors from analyst workspace.`,
      });
    }
  };

  const handleSaveEdgeEdits = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEdge || !editEdgeLabel.trim() || editEdgeFrom === editEdgeTo) return;
    setEdges((prev) =>
      prev.map((ed) =>
        ed.id === selectedEdge.id
          ? {
              ...ed,
              label: editEdgeLabel.trim(),
              from: editEdgeFrom,
              to: editEdgeTo,
              dashed: editEdgeDashed,
            }
          : ed
      )
    );
    logAuditEvent({
      action: 'INTEL_NOTE_CREATED',
      recordType: 'Intelligence',
      recordRef: selectedEdge.id,
      purpose: 'Updated connector relationship on link chart',
      outcome: 'Completed',
      details: `Updated connector to "${editEdgeLabel.trim()}" (${editEdgeFrom} → ${editEdgeTo}, ${editEdgeDashed ? 'Assumed/Dashed' : 'Confirmed/Solid'}).`,
    });
  };

  const handleDeleteEdge = (edgeId: string) => {
    const target = edges.find((e) => e.id === edgeId);
    setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    setSelectedEdgeId(null);
    if (target) {
      logAuditEvent({
        action: 'INTEL_NOTE_CREATED',
        recordType: 'Intelligence',
        recordRef: edgeId,
        purpose: 'Removed relationship connector from link chart',
        outcome: 'Completed',
        details: `Deleted connector "${target.label}" (${target.from} → ${target.to}) from analytical workspace.`,
      });
    }
  };

  const handleOpenAuthoritativeRecord = (node: GraphNode) => {
    if (!node.targetView || !node.targetId) return;
    if (node.targetView === 'case-workspace') setSelectedCaseId(node.targetId);
    if (node.targetView === 'subjects') setSelectedSubjectId(node.targetId);
    if (node.targetView === 'evidence') setSelectedEvidenceId(node.targetId);
    setActiveView(node.targetView);
  };

  const handleCreateIntelNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (summary.trim().length < 10 || assessment.trim().length < 10) return;
    addIntelligenceNote({
      linkedCaseRef: noteCaseRef || entitledCases[0]?.caseRef || 'UNASSIGNED',
      linkedEntityRefs: selectedNode ? [selectedNode.sublabel] : [],
      sourceEvaluation: sourceEval,
      intelEvaluation: intelEval,
      handlingCode,
      summary: summary.trim(),
      analyticalAssessment: assessment.trim(),
    });
    setSummary('');
    setAssessment('');
  };

  // Resolve full authoritative record for the selected node
  const selectedCaseRecord =
    selectedNode?.targetView === 'case-workspace'
      ? cases.find((c) => c.id === selectedNode.targetId)
      : undefined;
  const selectedSubjectRecord =
    selectedNode?.targetView === 'subjects'
      ? subjects.find((s) => s.id === selectedNode.targetId)
      : undefined;
  const selectedEvidenceRecord =
    selectedNode?.targetView === 'evidence'
      ? evidence.find((e) => e.id === selectedNode.targetId)
      : undefined;

  if (currentUser.role === 'system_admin' || entitledCases.length === 0) {
    return (
      <Card>
        <div className="py-10 text-center">
          <Lock className="mx-auto h-7 w-7 text-[#991b1b]" />
          <p className="mt-2 text-[14px] font-semibold text-[#102033]">Link Analysis Restricted</p>
          <p className="mt-1 text-[12px] text-[#5d7087]">
            Your active role ({currentUser.roleLabel}) does not have clearance to inspect operational intelligence graphs.
          </p>
        </div>
      </Card>
    );
  }

  const connectSourceNode = connectSourceId ? nodes.find((n) => n.id === connectSourceId) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#102033]">
            Intelligence Link Analysis & 5x5x5 Graded Assessments
          </h1>
          <p className="mt-0.5 text-[13px] text-[#43556a]">
            Drag and drop nodes to organize associations, draw or edit relationship connectors, and inspect full authoritative records.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="link-case-filter" className="text-[12px] font-medium text-[#5d7087] shrink-0">
            Graph Scope:
          </label>
          <SearchableSelect
            id="link-case-filter"
            value={selectedCaseFilter}
            onChange={setSelectedCaseFilter}
            emptyOption={{ value: 'ALL', label: 'All Entitled Cases (Cross-Case Links)' }}
            options={entitledCases.map((c) => ({
              value: c.id,
              label: `${c.caseRef} — ${c.template}`,
              sublabel: `${c.title} · ${c.region}`,
              keywords: `${c.caseRef} ${c.ownerName}`,
            }))}
            searchPlaceholder="Search cases by ref, category, or title…"
            className="min-w-[260px]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Interactive Drag-and-Drop SVG Graph */}
        <Card
          title="Interactive Association Network Graph"
          subtitle="Drag any node to reposition · Click a connector line to edit its relationship or delete it · Click Connect to draw new links."
          className="xl:col-span-2"
          action={
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAddNode((v) => !v)}
                className="inline-flex items-center gap-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#102033] hover:border-[#0b6e82] hover:text-[#0b6e82]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Node
              </button>
              <button
                type="button"
                onClick={() => {
                  setConnectMode((v) => !v);
                  setConnectSourceId(null);
                  setDragLineCursor(null);
                }}
                className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium ${
                  connectMode
                    ? 'border-[#0b6e82] bg-[#0b6e82] text-white'
                    : 'border-[#b4c2d1] bg-white text-[#102033] hover:border-[#0b6e82]'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                {connectMode ? (connectSourceId ? 'Click Target Node…' : 'Click Source Node…') : 'Connect Nodes'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNodes(buildInitialGraph.nodeList);
                  setEdges(buildInitialGraph.edgeList);
                  setSelectedNodeId(buildInitialGraph.nodeList[0]?.id ?? null);
                  setSelectedEdgeId(null);
                }}
                title="Reset chart positions and restore removed board items"
                className="inline-flex items-center gap-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#43556a] hover:bg-[#eef2f6]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Board
              </button>
            </div>
          }
        >
          {/* Add Node Inline Drawer */}
          {showAddNode && (
            <form
              onSubmit={handleAddCustomNode}
              className="mb-3 grid grid-cols-1 gap-2 rounded-md border border-[#9bd0dc] bg-[#e6f4f7] p-3 text-[12px] sm:grid-cols-4"
            >
              <select
                value={newNodeKind}
                onChange={(e) => setNewNodeKind(e.target.value as GraphNode['kind'])}
                className="rounded border border-[#b4c2d1] bg-white px-2 py-1.5"
              >
                <option value="Person">Person / Suspect</option>
                <option value="Asset">Vehicle / Document</option>
                <option value="Identifier">Phone / Account / IP</option>
                <option value="Evidence">Evidence / Exhibit</option>
                <option value="Case">Related Case</option>
              </select>
              <input
                type="text"
                required
                value={newNodeLabel}
                onChange={(e) => setNewNodeLabel(e.target.value)}
                placeholder="Node name / label *"
                className="rounded border border-[#b4c2d1] bg-white px-2 py-1.5"
              />
              <input
                type="text"
                value={newNodeSublabel}
                onChange={(e) => setNewNodeSublabel(e.target.value)}
                placeholder="Reference / tag"
                className="rounded border border-[#b4c2d1] bg-white px-2 py-1.5 font-mono text-[11px]"
              />
              <button
                type="submit"
                className="rounded bg-[#0b6e82] px-3 py-1.5 font-medium text-white hover:bg-[#085869]"
              >
                Place on Board
              </button>
            </form>
          )}

          {connectMode && (
            <div className="mb-2.5 rounded border border-[#9bd0dc] bg-[#e6f4f7] px-3 py-1.5 text-[12px] text-[#085869]">
              <strong>Connect Mode Active:</strong>{' '}
              {connectSourceId
                ? `Source selected (${connectSourceNode?.label}). Now click any other node to draw the relationship connector.`
                : 'Click a starting node, then click the target node to create a new connector.'}
            </div>
          )}

          <div className="overflow-x-auto rounded border border-[#e5ecf3] bg-[#f8fafc] select-none">
            <svg
              ref={svgRef}
              viewBox="0 0 920 480"
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerLeave={handleSvgPointerUp}
              className={`h-[440px] w-full min-w-[680px] ${draggingNodeId ? 'cursor-grabbing' : connectMode ? 'cursor-crosshair' : 'cursor-default'}`}
            >
              {/* Subtle background grid */}
              <defs>
                <pattern id="sentinel-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                  <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#e5ecf3" strokeWidth="0.75" />
                </pattern>
              </defs>
              <rect width="920" height="480" fill="url(#sentinel-grid)" />

              {/* Live rubber-band line while connecting */}
              {connectMode && connectSourceNode && dragLineCursor && (
                <line
                  x1={connectSourceNode.x}
                  y1={connectSourceNode.y}
                  x2={dragLineCursor.x}
                  y2={dragLineCursor.y}
                  stroke="#0b6e82"
                  strokeWidth={2.5}
                  strokeDasharray="6,4"
                />
              )}

              {/* Clickable Relationship Connectors */}
              {edges.map((ed) => {
                const a = nodes.find((n) => n.id === ed.from);
                const b = nodes.find((n) => n.id === ed.to);
                if (!a || !b) return null;
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                const isSelected = selectedEdgeId === ed.id;
                const labelWidth = Math.max(84, Math.min(148, ed.label.length * 5.8 + 16));
                return (
                  <g
                    key={ed.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedEdgeId(ed.id);
                      setSelectedNodeId(null);
                    }}
                    className="cursor-pointer"
                  >
                    {/* Wide invisible hit target for easy clicking */}
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={14} />
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={isSelected ? '#0b6e82' : ed.dashed ? '#b45309' : '#64748b'}
                      strokeWidth={isSelected ? 3.2 : 1.8}
                      strokeDasharray={ed.dashed ? '6,4' : undefined}
                    />
                    <rect
                      x={mx - labelWidth / 2}
                      y={my - 10}
                      width={labelWidth}
                      height={20}
                      rx={4}
                      fill={isSelected ? '#e6f4f7' : '#ffffff'}
                      stroke={isSelected ? '#0b6e82' : '#cbd5e1'}
                      strokeWidth={isSelected ? 1.5 : 1}
                    />
                    <text
                      x={mx}
                      y={my + 3.5}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={isSelected ? '700' : '500'}
                      fill={isSelected ? '#085869' : '#334155'}
                      fontFamily="IBM Plex Sans, sans-serif"
                    >
                      {ed.label.length > 22 ? `${ed.label.slice(0, 20)}…` : ed.label}
                    </text>
                  </g>
                );
              })}

              {/* Draggable Nodes */}
              {nodes.map((node) => {
                const isSelected = selectedNodeId === node.id;
                const isConnectOrigin = connectSourceId === node.id;
                const shortLabel = node.label.length > 21 ? `${node.label.slice(0, 19)}…` : node.label;
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onPointerDown={(e) => handleNodePointerDown(e, node.id)}
                    className={connectMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}
                  >
                    <circle
                      r={isSelected || isConnectOrigin ? 26 : 22}
                      fill={node.color}
                      stroke={isConnectOrigin ? '#b45309' : isSelected ? '#0b6e82' : '#ffffff'}
                      strokeWidth={isSelected || isConnectOrigin ? 3.5 : 2.5}
                    />
                    <text
                      y={3}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#ffffff"
                      fontFamily="IBM Plex Sans, sans-serif"
                    >
                      {node.kind.slice(0, 4).toUpperCase()}
                    </text>
                    <rect
                      x={-76}
                      y={27}
                      width={152}
                      height={32}
                      rx={4}
                      fill="#ffffff"
                      stroke={isSelected ? '#0b6e82' : '#cbd5e1'}
                      strokeWidth={isSelected ? 1.5 : 1}
                    />
                    <text
                      y={41}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill="#102033"
                      fontFamily="IBM Plex Sans, sans-serif"
                    >
                      {shortLabel}
                    </text>
                    <text
                      y={53}
                      textAnchor="middle"
                      fontSize="8.5"
                      fill="#5d7087"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {node.sublabel.length > 24 ? `${node.sublabel.slice(0, 22)}…` : node.sublabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5d7087]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1">
                <Move className="h-3.5 w-3.5 text-[#0b6e82]" /> Drag nodes freely
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0f2744]" /> Case
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0b6e82]" /> Person
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#475569]" /> Asset
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#166534]" /> Exhibit
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#b45309]" /> Identifier
              </span>
            </div>
            <span className="flex items-center gap-1 text-[#085869]">
              <ShieldCheck className="h-3.5 w-3.5" /> Board edits are non-destructive & audited
            </span>
          </div>
        </Card>

        {/* Full-Detail Inspector (Node OR Connector) */}
        <Card
          title={selectedEdge ? 'Selected Connector Editor' : 'Selected Node — Full Dossier Inspector'}
          subtitle={
            selectedEdge
              ? 'Update relationship label, re-route endpoints, or delete connector'
              : 'Complete authoritative attributes, provenance, and board controls'
          }
        >
          {selectedEdge ? (
            <form onSubmit={handleSaveEdgeEdits} className="space-y-3 text-[12px]">
              <div>
                <label className="block font-medium text-[#102033]">Relationship Type / Label</label>
                <input
                  type="text"
                  required
                  value={editEdgeLabel}
                  onChange={(e) => setEditEdgeLabel(e.target.value)}
                  className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {RELATIONSHIP_PRESETS.slice(0, 8).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEditEdgeLabel(preset)}
                      className="rounded border border-[#d6dfe8] bg-[#f8fafc] px-1.5 py-0.5 text-[10px] text-[#43556a] hover:border-[#0b6e82] hover:text-[#0b6e82]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#102033]">Source Node (From)</label>
                <SearchableSelect
                  value={editEdgeFrom}
                  onChange={setEditEdgeFrom}
                  options={nodes.map((n) => ({
                    value: n.id,
                    label: `[${n.kind}] ${n.label}`,
                    sublabel: n.sublabel,
                  }))}
                  searchPlaceholder="Search graph nodes…"
                  className="mt-1"
                />
              </div>

              <div>
                <label className="block font-medium text-[#102033]">Target Node (To)</label>
                <SearchableSelect
                  value={editEdgeTo}
                  onChange={setEditEdgeTo}
                  options={nodes.map((n) => ({
                    value: n.id,
                    label: `[${n.kind}] ${n.label}`,
                    sublabel: n.sublabel,
                  }))}
                  searchPlaceholder="Search graph nodes…"
                  className="mt-1"
                />
              </div>

              <label className="flex items-center gap-2 text-[#102033]">
                <input
                  type="checkbox"
                  checked={editEdgeDashed}
                  onChange={(e) => setEditEdgeDashed(e.target.checked)}
                  className="h-4 w-4 rounded border-[#b4c2d1]"
                />
                <span>Dashed line (Assumed / Unverified association)</span>
              </label>

              <div className="flex items-center gap-2 border-t border-[#e5ecf3] pt-3">
                <button
                  type="submit"
                  disabled={editEdgeFrom === editEdgeTo}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded bg-[#0b6e82] px-3 py-1.5 font-medium text-white hover:bg-[#085869] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" /> Save Connector
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteEdge(selectedEdge.id)}
                  className="inline-flex items-center gap-1 rounded border border-[#f5b8b8] bg-[#fef2f2] px-3 py-1.5 font-medium text-[#991b1b] hover:bg-[#fee2e2]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </form>
          ) : selectedNode ? (
            <div className="space-y-3.5 text-[12px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusChip label={selectedNode.kind} tone="accent" />
                <span className="font-mono text-[11px] font-semibold text-[#0b6e82]">{selectedNode.sublabel}</span>
              </div>

              {/* Full Case Details */}
              {selectedCaseRecord && (
                <div className="space-y-2.5 rounded border border-[#e5ecf3] bg-[#f8fafc] p-3">
                  <p className="text-[13px] font-semibold text-[#102033]">{selectedCaseRecord.title}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusChip label={selectedCaseRecord.stage} tone="accent" />
                    <StatusChip label={selectedCaseRecord.priority} tone={priorityTone(selectedCaseRecord.priority)} />
                    <StatusChip
                      label={selectedCaseRecord.sensitivity}
                      tone={sensitivityTone(selectedCaseRecord.sensitivity)}
                    />
                  </div>
                  <p className="text-[#43556a]">{selectedCaseRecord.narrative}</p>
                  <dl className="grid grid-cols-2 gap-2 border-t border-[#e5ecf3] pt-2 text-[11px]">
                    <div>
                      <dt className="text-[#5d7087]">Unit / Owner</dt>
                      <dd className="font-medium text-[#102033]">{selectedCaseRecord.ownerName}</dd>
                    </div>
                    <div>
                      <dt className="text-[#5d7087]">Location</dt>
                      <dd className="font-medium text-[#102033]">{selectedCaseRecord.occurrenceLocation}</dd>
                    </div>
                    <div>
                      <dt className="text-[#5d7087]">Occurrence Date</dt>
                      <dd className="font-medium text-[#102033]">{selectedCaseRecord.occurrenceDate}</dd>
                    </div>
                    <div>
                      <dt className="text-[#5d7087]">Legal Hold</dt>
                      <dd className="font-medium text-[#102033]">{selectedCaseRecord.legalHold ? 'Active' : 'None'}</dd>
                    </div>
                  </dl>
                </div>
              )}

              {/* Full Subject / Suspect Details (with Portrait & Physical Descriptors) */}
              {selectedSubjectRecord && (
                <div className="space-y-2.5 rounded border border-[#e5ecf3] bg-[#f8fafc] p-3">
                  <div className="flex items-start gap-3">
                    <SubjectPortrait
                      src={selectedSubjectRecord.portraitDataUrl}
                      name={selectedSubjectRecord.displayName}
                      authority={selectedSubjectRecord.portraitAuthority}
                      size="md"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[13px] font-semibold text-[#102033]">{selectedSubjectRecord.displayName}</p>
                      <div className="flex flex-wrap gap-1">
                        <StatusChip
                          label={selectedSubjectRecord.verificationStatus}
                          tone={verificationTone(selectedSubjectRecord.verificationStatus)}
                        />
                        {selectedSubjectRecord.criminalProfile?.custodyStatus && (
                          <StatusChip
                            label={selectedSubjectRecord.criminalProfile.custodyStatus}
                            tone="warning"
                          />
                        )}
                      </div>
                      <p className="text-[10px] text-[#5d7087]">{selectedSubjectRecord.sourceReliability}</p>
                    </div>
                  </div>

                  {selectedSubjectRecord.portraitAuthority && (
                    <p className="text-[10px] text-[#085869]">
                      <strong>Portrait Authority:</strong> {selectedSubjectRecord.portraitAuthority}
                    </p>
                  )}

                  {selectedSubjectRecord.criminalProfile?.officerSafetyFlags &&
                    selectedSubjectRecord.criminalProfile.officerSafetyFlags.length > 0 && (
                      <div className="rounded border border-[#f5d08a] bg-[#fef9eb] p-2 text-[11px] text-[#92400e]">
                        <span className="flex items-center gap-1 font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5" /> Safety Flags:
                        </span>
                        {selectedSubjectRecord.criminalProfile.officerSafetyFlags.join(', ')}
                      </div>
                    )}

                  {/* Full Physical Description & Demographics */}
                  {selectedSubjectRecord.criminalProfile && (
                    <div className="rounded border border-[#e5ecf3] bg-white p-2.5 text-[11px] space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[#0b6e82]">
                        Physical Description & Demographics
                      </p>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[#102033]">
                        <span>
                          <strong className="text-[#5d7087]">Height:</strong>{' '}
                          {selectedSubjectRecord.criminalProfile.heightCm || '—'}
                        </span>
                        <span>
                          <strong className="text-[#5d7087]">Build:</strong>{' '}
                          {selectedSubjectRecord.criminalProfile.build || '—'}
                        </span>
                        <span>
                          <strong className="text-[#5d7087]">Complexion:</strong>{' '}
                          {selectedSubjectRecord.criminalProfile.complexion || '—'}
                        </span>
                        <span>
                          <strong className="text-[#5d7087]">Hair:</strong>{' '}
                          {selectedSubjectRecord.criminalProfile.hairDescription || '—'}
                        </span>
                        <span>
                          <strong className="text-[#5d7087]">DOB / Age:</strong>{' '}
                          {selectedSubjectRecord.criminalProfile.dateOfBirth ||
                            selectedSubjectRecord.criminalProfile.estimatedAge ||
                            '—'}
                        </span>
                        <span>
                          <strong className="text-[#5d7087]">Gender:</strong>{' '}
                          {selectedSubjectRecord.criminalProfile.gender || '—'}
                        </span>
                        <span className="col-span-2">
                          <strong className="text-[#5d7087]">Nationality / Occupation:</strong>{' '}
                          {[
                            selectedSubjectRecord.criminalProfile.nationality,
                            selectedSubjectRecord.criminalProfile.occupation,
                          ]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </span>
                      </div>
                      {selectedSubjectRecord.criminalProfile.distinguishingMarks && (
                        <p className="pt-1 text-[#43556a]">
                          <strong>Marks / Scars:</strong> {selectedSubjectRecord.criminalProfile.distinguishingMarks}
                        </p>
                      )}
                      {selectedSubjectRecord.criminalProfile.lastSeenClothing && (
                        <p className="text-[#43556a]">
                          <strong>Last Seen Wearing:</strong> {selectedSubjectRecord.criminalProfile.lastSeenClothing}
                        </p>
                      )}
                    </div>
                  )}

                  <p className="text-[11px] text-[#43556a]">
                    <strong>Provenance:</strong> {selectedSubjectRecord.provenance}
                  </p>

                  {selectedSubjectRecord.aliases.length > 0 && (
                    <p className="text-[11px] text-[#43556a]">
                      <strong>Aliases:</strong> {selectedSubjectRecord.aliases.join(', ')}
                    </p>
                  )}

                  {selectedSubjectRecord.criminalProfile?.modusOperandi && (
                    <p className="text-[11px] text-[#102033]">
                      <strong>Modus Operandi:</strong> {selectedSubjectRecord.criminalProfile.modusOperandi}
                    </p>
                  )}

                  {selectedSubjectRecord.criminalProfile?.allegedOffences &&
                    selectedSubjectRecord.criminalProfile.allegedOffences.length > 0 && (
                      <p className="text-[11px] text-[#991b1b]">
                        <strong>Alleged Offences:</strong>{' '}
                        {selectedSubjectRecord.criminalProfile.allegedOffences.join('; ')}
                      </p>
                    )}

                  {selectedSubjectRecord.address && (
                    <p className="text-[11px] text-[#43556a]">
                      <strong>Address:</strong> {selectedSubjectRecord.address}
                    </p>
                  )}

                  <div className="space-y-1.5 border-t border-[#e5ecf3] pt-2">
                    <MaskedField
                      label="NRC Number"
                      value={selectedSubjectRecord.identifiers.nrcNumber}
                      kind="nrc"
                      recordRef={selectedSubjectRecord.entityRef}
                      canReveal={canRevealFields}
                    />
                    <MaskedField
                      label="Phone Number"
                      value={selectedSubjectRecord.identifiers.phoneNumber}
                      kind="phone"
                      recordRef={selectedSubjectRecord.entityRef}
                      canReveal={canRevealFields}
                    />
                    {selectedSubjectRecord.identifiers.passportNumber && (
                      <MaskedField
                        label="Passport"
                        value={selectedSubjectRecord.identifiers.passportNumber}
                        kind="passport"
                        recordRef={selectedSubjectRecord.entityRef}
                        canReveal={canRevealFields}
                      />
                    )}
                    {selectedSubjectRecord.identifiers.registrationPlate && (
                      <p className="font-mono text-[11px] text-[#102033]">
                        <strong>Vehicle Plate:</strong> {selectedSubjectRecord.identifiers.registrationPlate}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Full Evidence Details */}
              {selectedEvidenceRecord && (
                <div className="space-y-2 rounded border border-[#e5ecf3] bg-[#f8fafc] p-3">
                  <p className="text-[13px] font-semibold text-[#102033]">{selectedEvidenceRecord.description}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusChip label={selectedEvidenceRecord.kind} tone="accent" />
                    <StatusChip label={selectedEvidenceRecord.sealStatus} tone="success" />
                    <StatusChip label={selectedEvidenceRecord.caseRef} tone="neutral" />
                  </div>
                  <p className="text-[11px] text-[#43556a]">
                    <strong>Storage:</strong> {selectedEvidenceRecord.storageLocation}
                  </p>
                  <p className="text-[11px] text-[#43556a]">
                    <strong>Collector:</strong> {selectedEvidenceRecord.collectorName} ·{' '}
                    <strong>Custody Events:</strong> {selectedEvidenceRecord.custodyChain.length}
                  </p>
                  {selectedEvidenceRecord.sha256Hash && (
                    <p className="font-mono text-[10px] text-[#5d7087] break-all">
                      SHA-256: {selectedEvidenceRecord.sha256Hash}
                    </p>
                  )}
                </div>
              )}

              {/* Board Node Label & Note Editor */}
              <form onSubmit={handleSaveNodeEdits} className="space-y-2 border-t border-[#e5ecf3] pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5d7087]">
                  Update Node on Board ({edges.filter((e) => e.from === selectedNode.id || e.to === selectedNode.id).length} links)
                </p>
                <input
                  type="text"
                  value={editNodeLabel}
                  onChange={(e) => setEditNodeLabel(e.target.value)}
                  placeholder="Node display label"
                  className="w-full rounded border border-[#b4c2d1] px-2.5 py-1 text-[12px]"
                />
                <input
                  type="text"
                  value={editNodeNote}
                  onChange={(e) => setEditNodeNote(e.target.value)}
                  placeholder="Analyst chart note…"
                  className="w-full rounded border border-[#b4c2d1] px-2.5 py-1 text-[12px]"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#102033] hover:bg-[#eef2f6]"
                  >
                    <Save className="h-3.5 w-3.5 text-[#0b6e82]" /> Update Node
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteNode(selectedNode.id)}
                    className="inline-flex items-center gap-1 rounded border border-[#f5b8b8] bg-[#fef2f2] px-2.5 py-1.5 text-[11px] font-medium text-[#991b1b] hover:bg-[#fee2e2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </form>

              {selectedNode.targetView && (
                <button
                  type="button"
                  onClick={() => handleOpenAuthoritativeRecord(selectedNode)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#0b6e82] px-3 py-2 text-[12px] font-medium text-white hover:bg-[#085869]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Full Authoritative Record
                </button>
              )}
            </div>
          ) : (
            <p className="text-[12px] text-[#5d7087]">
              Click any node to inspect its full dossier, or click any connector line to update its relationship.
            </p>
          )}
        </Card>
      </div>

      {/* 5x5x5 Intelligence Note Register & Composer */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Draft 5x5x5 Graded Intelligence Note" subtitle="Standard Source / Accuracy / Handling evaluation.">
          <form onSubmit={handleCreateIntelNote} className="space-y-2.5 text-[12px]">
            <div>
              <label className="block font-medium text-[#102033]">Linked Case</label>
              <SearchableSelect
                value={noteCaseRef}
                onChange={setNoteCaseRef}
                options={entitledCases.map((c) => ({
                  value: c.caseRef,
                  label: `${c.caseRef} — ${c.template}`,
                  sublabel: `${c.title} · ${c.region}`,
                  keywords: `${c.caseRef} ${c.ownerName}`,
                }))}
                searchPlaceholder="Search linked case…"
                className="mt-1"
              />
            </div>
            <div>
              <label className="block font-medium text-[#102033]">Source Reliability (A–D)</label>
              <select
                value={sourceEval}
                onChange={(e) => setSourceEval(e.target.value as IntelligenceNote['sourceEvaluation'])}
                className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
              >
                <option value="A - Always Reliable">A - Always Reliable</option>
                <option value="B - Mostly Reliable">B - Mostly Reliable</option>
                <option value="C - Sometimes Reliable">C - Sometimes Reliable</option>
                <option value="D - Unreliable / Unknown">D - Unreliable / Unknown</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#102033]">Information Accuracy (1–4)</label>
              <select
                value={intelEval}
                onChange={(e) => setIntelEval(e.target.value as IntelligenceNote['intelEvaluation'])}
                className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
              >
                <option value="1 - Known Directly">1 - Known Directly</option>
                <option value="2 - Known Indirectly (Corroborated)">2 - Known Indirectly (Corroborated)</option>
                <option value="3 - Known Indirectly">3 - Known Indirectly</option>
                <option value="4 - Cannot Be Judged">4 - Cannot Be Judged</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#102033]">Handling Code (H1–H4)</label>
              <select
                value={handlingCode}
                onChange={(e) => setHandlingCode(e.target.value as IntelligenceNote['handlingCode'])}
                className="mt-1 w-full rounded border border-[#b4c2d1] bg-white px-2.5 py-1.5"
              >
                <option value="H1 - Lawful Internal Share">H1 - Lawful Internal Share</option>
                <option value="H2 - Restricted to Case Team">H2 - Restricted to Case Team</option>
                <option value="H3 - Supervisor / Compliance Only">H3 - Supervisor / Compliance Only</option>
                <option value="H4 - Originator Approval Required">H4 - Originator Approval Required</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Concise intelligence summary (min 10 chars) *"
              className="w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
            />
            <textarea
              rows={3}
              required
              value={assessment}
              onChange={(e) => setAssessment(e.target.value)}
              placeholder="Analytical assessment & corroboration gaps (min 10 chars) *"
              className="w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#0b6e82] px-3 py-2 font-medium text-white hover:bg-[#085869]"
            >
              <FilePlus2 className="h-4 w-4" />
              Save Graded Intelligence Note
            </button>
          </form>
        </Card>

        <Card
          title={`Graded Intelligence Register (${intelligenceNotes.length})`}
          subtitle="Non-autonomous analytical records attributed to author and handling code."
          className="xl:col-span-2"
        >
          <ul className="space-y-3">
            {intelligenceNotes.map((n) => (
              <li key={n.id} className="rounded border border-[#d6dfe8] bg-[#f8fafc] p-3.5 text-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="flex items-center gap-1 font-mono font-semibold text-[#0b6e82]">
                      <Network className="h-3.5 w-3.5" /> {n.noteRef}
                    </span>
                    <StatusChip label={`Grade ${n.sourceEvaluation[0]}${n.intelEvaluation[0]}`} tone="accent" />
                    <StatusChip label={n.handlingCode.split(' - ')[0]} tone="warning" />
                    <StatusChip label={n.linkedCaseRef} tone="neutral" />
                  </div>
                  <span className="font-mono text-[11px] text-[#5d7087]">
                    {n.createdAt.slice(0, 16).replace('T', ' ')}Z
                  </span>
                </div>
                <p className="mt-1.5 font-semibold text-[#102033]">{n.summary}</p>
                <p className="mt-1 text-[#43556a]">{n.analyticalAssessment}</p>
                <p className="mt-1.5 text-[11px] text-[#5d7087]">
                  Author: <strong>{n.authorName}</strong> ({n.authorRole}) · Source: {n.sourceEvaluation} · Accuracy:{' '}
                  {n.intelEvaluation}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
};

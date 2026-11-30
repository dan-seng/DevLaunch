"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ReactFlow, Background, Controls, Handle, Position, MarkerType, type NodeProps, type Node, type ReactFlowInstance } from "@xyflow/react";
import { FileCode2, Folder, ChevronRight, Maximize2, Minimize2 } from "lucide-react";
import dagre from "@dagrejs/dagre";
import type { MapNode, MapEdge } from "@/lib/architecture/projection";
import "@xyflow/react/dist/style.css";

type DisplayNode = Node<{ label: string; path: string; folder: boolean; count: number; expanded?: boolean; changeStatus?: string; changedCount?: number; onActivate: () => void }>;
function RepositoryNode({ data }: NodeProps<DisplayNode>) {
  const label = data.folder ? `${data.expanded ? "Collapse" : "Expand"} folder ${data.path}, ${data.count} files${data.changedCount ? `, ${data.changedCount} pull request changes` : ""}` : `Inspect ${data.path}${data.changeStatus ? `, pull request ${data.changeStatus}` : ""}`;
  return <>
    <Handle type="target" position={Position.Left} isConnectable={false} />
    <button type="button" className="architecture-node" data-change-status={data.changeStatus} title={data.path} aria-label={label}
      onClick={(event) => { event.stopPropagation(); data.onActivate(); }}>
      <div className="flex min-w-0 items-center gap-2">
        {data.folder ? <Folder size={17} aria-hidden="true" /> : <FileCode2 size={17} aria-hidden="true" />}
        <span className="truncate font-medium">{data.label}</span>
        {data.folder && <ChevronRight className={`ml-auto shrink-0 transition-transform ${data.expanded ? "rotate-90" : ""}`} size={14} aria-hidden="true" />}
      </div>
      <span className="mt-2 block truncate text-xs text-on-surface-variant">{data.folder ? `${data.count} files · ${data.expanded ? "collapse" : "expand"}` : data.path}</span>
      {data.changedCount ? <span className="mt-1 block truncate text-[10px] text-on-surface-variant">{data.folder ? `${data.changedCount} PR files` : `PR · ${data.changeStatus}`}</span> : null}
    </button>
    <Handle type="source" position={Position.Right} isConnectable={false} />
  </>;
}
const nodeTypes = { repository: RepositoryNode };

export default function MapCanvas({ nodes: inputNodes, edges: inputEdges, selected, onSelect }: {
  nodes: MapNode[]; edges: MapEdge[]; selected: string | null; onSelect: (node: MapNode) => void;
}) {
  const [instance, setInstance] = useState<ReactFlowInstance<DisplayNode> | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const canvasRef = useRef<HTMLDivElement>(null);
  const positions = useMemo(() => {
    const graph = new dagre.graphlib.Graph({ multigraph: true }).setDefaultEdgeLabel(() => ({}));
    graph.setGraph({ rankdir: "LR", nodesep: 30, ranksep: 90, marginx: 32, marginy: 32 });
    inputNodes.forEach((node) => graph.setNode(node.id, { width: 230, height: 78 }));
    inputEdges.forEach((edge) => graph.setEdge(edge.source, edge.target, {}, edge.id));
    dagre.layout(graph);
    return new Map(inputNodes.map((node) => [node.id, { x: graph.node(node.id).x - 115, y: graph.node(node.id).y - 39 }]));
  }, [inputNodes, inputEdges]);
  const nodes: DisplayNode[] = inputNodes.map((node) => ({
    id: node.id, type: "repository", position: positions.get(node.id)!, selected: node.id === selected,
    focusable: false,
    data: { label: node.path.split("/").pop() ?? node.path, path: node.path, folder: node.folder, count: node.count, expanded: node.expanded, changeStatus: node.changeStatus, changedCount: node.changedCount, onActivate: () => onSelect(node) },
    ariaLabel: node.folder ? `Expand folder ${node.path}, ${node.count} files` : `Inspect ${node.path}`,
  }));
  const edges = useMemo(() => inputEdges.map((edge) => ({
    ...edge, label: edge.kind === "contains" ? "contains" : `${edge.kind === "reexports" ? "reexport" : "import"}${edge.typeOnly ? " · type" : ""}${edge.count > 1 ? ` ×${edge.count}` : ""}`,
    markerEnd: { type: MarkerType.ArrowClosed, color: "var(--on-surface-variant)" },
    style: { stroke: edge.kind === "contains" ? "var(--outline)" : "var(--on-surface-variant)", strokeDasharray: edge.kind === "contains" ? "2 5" : edge.typeOnly ? "5 4" : undefined },
  })), [inputEdges]);
  useEffect(() => { if (instance) void instance.fitView({ padding: fullscreen ? 0.12 : 0.2, duration: 0, maxZoom: 1 }); }, [instance, positions, fullscreen]);
  useEffect(() => {
    const syncFullscreen = () => setFullscreen(document.fullscreenElement === canvasRef.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);
  const toggleFullscreen = async () => {
    setFullscreenError("");
    try {
      if (document.fullscreenElement === canvasRef.current) await document.exitFullscreen();
      else if (canvasRef.current?.requestFullscreen) await canvasRef.current.requestFullscreen({ navigationUI: "hide" });
      else setFullscreenError("This browser does not support fullscreen mode.");
    } catch {
      setFullscreenError("The browser could not enter fullscreen mode. Try again from the map button.");
    }
  };
  return <div ref={canvasRef} className="architecture-canvas relative h-[480px] min-w-0 lg:h-[580px]" aria-label="Repository dependency graph">
    <button type="button" className="absolute right-3 top-3 z-10 inline-flex h-9 items-center gap-2 rounded-md border border-outline bg-surface-container px-3 text-xs font-medium text-on-surface shadow-sm hover:bg-surface-variant focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => void toggleFullscreen()} aria-label={fullscreen ? "Exit browser fullscreen" : "Enter browser fullscreen"} aria-pressed={fullscreen} title={fullscreen ? "Exit fullscreen (Esc)" : "Enter browser fullscreen"}>
      {fullscreen ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
      {fullscreen ? "Exit fullscreen" : "Fullscreen"}
    </button>
    {fullscreenError && <p role="alert" className="absolute right-3 top-14 z-10 max-w-xs rounded-md border border-outline bg-surface-container px-3 py-2 text-xs text-on-surface">{fullscreenError}</p>}
    <ReactFlow<DisplayNode> nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={setInstance}
      onNodeClick={(_, node) => { const original = inputNodes.find((item) => item.id === node.id); if (original) onSelect(original); }}
      nodesDraggable={false} nodesConnectable={false} edgesFocusable={false} minZoom={0.1} maxZoom={2}
      fitView fitViewOptions={{ maxZoom: 1 }} onlyRenderVisibleElements preventScrolling={false}>
      <Background color="var(--outline)" gap={24} size={1} />
      <Controls showInteractive={false} />
    </ReactFlow>
  </div>;
}

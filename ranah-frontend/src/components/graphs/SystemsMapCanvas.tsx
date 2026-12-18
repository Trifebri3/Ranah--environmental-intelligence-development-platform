import { useCallback, useEffect, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  Connection,
  Edge,
  Node,
} from '@xyflow/react';

const CATEGORY_COLORS: Record<string, string> = {
  Driver: '#dbeafe',
  'Root Cause': '#dbeafe',
  Pressure: '#fef3c7',
  'Direct Cause': '#fef3c7',
  State: '#fee2e2',
  'Core Problem': '#fee2e2',
  Impact: '#fce7f3',
  Effect: '#fce7f3',
  Response: '#d1fae5',
  Intervention: '#d1fae5',
};

interface Props {
  graph: {
    title?: string;
    map_type?: string;
    nodes: any[];
    edges: any[];
    graph_metrics?: any;
  };
  height?: number;
  showMiniMap?: boolean;
  onSave?: (nodes: Node[], edges: Edge[]) => void;
  onNodeAsk?: (label: string, category: string) => void;
}

export function SystemsMapCanvas({ graph, height = 380, showMiniMap = false, onSave, onNodeAsk }: Props) {
  const [selectedNode, setSelectedNode] = useState<{ label: string; category: string } | null>(null);
  const styleNodes = (rawNodes: any[]): Node[] =>
    (rawNodes || []).map((n) => ({
      ...n,
      data: {
        ...n.data,
        label: `[${n.data?.category || 'Node'}] ${n.data?.label || n.id}`,
      },
      style: {
        background: CATEGORY_COLORS[n.data?.category] || '#f8fafc',
        border: '1px solid #94a3b8',
        borderRadius: 10,
        padding: 8,
        fontSize: 11,
        fontWeight: 600,
        width: 205,
        color: '#0f172a',
      },
    }));

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(styleNodes(graph?.nodes || []));
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(graph?.edges || []);

  useEffect(() => {
    setNodes(styleNodes(graph?.nodes || []));
    setEdges(graph?.edges || []);
  }, [graph]);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge({ ...params, animated: true }, eds)),
    [setEdges]
  );

  const handleAddNode = () => {
    const id = `custom-${Date.now()}`;
    const newNode: Node = {
      id,
      position: { x: 180 + Math.random() * 200, y: 180 + Math.random() * 80 },
      data: { label: '[Response] Intervensi Baru', category: 'Response' },
      style: {
        background: '#d1fae5',
        border: '1px solid #059669',
        borderRadius: 10,
        padding: 8,
        fontSize: 11,
        fontWeight: 600,
        width: 195,
      },
    };
    setNodes((nds) => [...nds, newNode]);
  };

  return (
    <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-200">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700 mr-2">
            {graph?.map_type || 'DPSIR'}
          </span>
          <span className="text-sm font-semibold text-slate-800">{graph?.title}</span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleAddNode}
            className="text-xs px-2.5 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 font-medium"
          >
            + Tambah Node
          </button>
          {onSave && (
            <button
              onClick={() => onSave(nodes, edges)}
              className="text-xs px-2.5 py-1 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 font-medium"
            >
              Simpan Map
            </button>
          )}
        </div>
      </div>
      <div style={{ width: '100%', height }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_e, node) => {
            const rawLabel = String(node.data?.label || node.id).replace(/^\[[^\]]+\]\s*/, '');
            const cat = String(node.data?.category || 'Faktor');
            setSelectedNode({ label: rawLabel, category: cat });
          }}
          fitView
        >
          <Background color="#E9E3D8" gap={18} />
          <Controls showInteractive={false} />
          {showMiniMap && <MiniMap />}
        </ReactFlow>
      </div>
      {selectedNode && (
        <div className="px-3.5 py-2.5 bg-[#F8F7F2] border-t border-[#E9E3D8] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-bold text-[#354F3D] mr-1.5">[{selectedNode.category}]</span>
            <span className="text-[#223026] font-medium">{selectedNode.label}</span>
          </div>
          {onNodeAsk && (
            <button
              onClick={() => onNodeAsk(selectedNode.label, selectedNode.category)}
              className="px-3 py-1 rounded-lg bg-[#354F3D] hover:bg-[#2A4031] text-white font-semibold text-[11px]"
            >
              Tanya RANAH tentang faktor ini →
            </button>
          )}
        </div>
      )}
    </div>
  );
}

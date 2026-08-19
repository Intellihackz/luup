"use client";

import { useEffect, useRef, type DragEvent } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeTypes,
  type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import type {
  ActionType,
  AgentAction,
  AgentCondition,
  Chain,
  ConditionType,
  Protocol,
} from "@luuup/chain-adapters";
import { ConditionNode } from "@/components/agent-flow/canvas/condition-node";
import { ActionNode } from "@/components/agent-flow/canvas/action-node";
import { AddStepNode } from "@/components/agent-flow/canvas/add-step-node";
import { PALETTE_DRAG_MIME, type PaletteKind } from "@/components/agent-flow/canvas/integrations-sidebar";

const nodeTypes: NodeTypes = {
  condition: ConditionNode,
  action: ActionNode,
  addStep: AddStepNode,
};

// Only the trigger is on the canvas by default — the action node is added
// (and the add-step placeholder pushed down) once the user configures or
// drags in an action.
// Offset clear of the floating integrations sidebar so nodes don't spawn
// underneath it.
const CANVAS_START_X = 340;

const initialNodes: Node[] = [
  {
    id: "condition",
    type: "condition",
    position: { x: CANVAS_START_X, y: 20 },
    data: {},
    dragHandle: ".drag-handle",
  },
  { id: "add-step", type: "addStep", position: { x: CANVAS_START_X, y: 220 }, data: {} },
];

const conditionOnlyEdges: Edge[] = [
  {
    id: "condition-addstep",
    source: "condition",
    target: "add-step",
    style: { strokeDasharray: "4 4" },
  },
];

const withActionEdges: Edge[] = [
  { id: "condition-action", source: "condition", target: "action" },
  {
    id: "action-addstep",
    source: "action",
    target: "add-step",
    style: { strokeDasharray: "4 4" },
  },
];

function ensureActionNode(nodes: Node[], data: Record<string, unknown>, position?: XYPosition): Node[] {
  if (nodes.some((n) => n.id === "action")) return nodes;
  const shifted = nodes.map((n) =>
    n.id === "add-step" ? { ...n, position: { x: n.position.x, y: n.position.y + 200 } } : n
  );
  return [
    ...shifted,
    {
      id: "action",
      type: "action",
      position: position ?? { x: CANVAS_START_X, y: 220 },
      data,
      dragHandle: ".drag-handle",
    },
  ];
}

interface FlowEditorProps {
  chain: Chain;
  condition: AgentCondition | null;
  onConditionChange: (condition: AgentCondition) => void;
  action: AgentAction | null;
  onActionChange: (action: AgentAction) => void;
  defaultWalletAddress: string;
  pendingConditionType: ConditionType | null;
  pendingActionType: ActionType | null;
  pendingActionProtocol: Protocol | null;
  onPendingConditionHandled: () => void;
  onPendingActionHandled: () => void;
  onIntegrationDrop: (kind: PaletteKind, type: string, protocol?: Protocol) => void;
}

function FlowEditorInner({
  chain,
  condition,
  onConditionChange,
  action,
  onActionChange,
  defaultWalletAddress,
  pendingConditionType,
  pendingActionType,
  pendingActionProtocol,
  onPendingConditionHandled,
  onPendingActionHandled,
  onIntegrationDrop,
}: FlowEditorProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(conditionOnlyEdges);
  const { screenToFlowPosition } = useReactFlow();
  // Set synchronously in handleDrop, read once by the node-sync effect below
  // when it creates the action node — a ref (not state) so the drop itself
  // doesn't trigger an extra render.
  const pendingDropPosition = useRef<XYPosition | null>(null);

  const actionNodeExists = nodes.some((n) => n.id === "action");

  // Node position is owned by React Flow's internal state (so dragging
  // persists); this only syncs the config data in from parent state without
  // touching position. It also lazily creates the action node the first
  // time an action exists or is being configured.
  useEffect(() => {
    const actionData = {
      action,
      chain,
      onChange: onActionChange,
      pendingType: pendingActionType,
      pendingProtocol: pendingActionProtocol,
      onPendingTypeHandled: onPendingActionHandled,
    };
    setNodes((nds) => {
      const dropPosition = pendingDropPosition.current ?? undefined;
      pendingDropPosition.current = null;
      const next =
        action || pendingActionType ? ensureActionNode(nds, actionData, dropPosition) : nds;
      return next.map((n) => {
        if (n.id === "condition") {
          return {
            ...n,
            data: {
              condition,
              chain,
              defaultWalletAddress,
              onChange: onConditionChange,
              pendingType: pendingConditionType,
              onPendingTypeHandled: onPendingConditionHandled,
            },
          };
        }
        if (n.id === "action") {
          return { ...n, data: actionData };
        }
        if (n.id === "add-step") {
          const hasAction = next.some((nn) => nn.id === "action");
          return {
            ...n,
            data: {
              disabled: hasAction,
              onAdd: () =>
                setNodes((cur) => ensureActionNode(cur, actionData)),
            },
          };
        }
        return n;
      });
    });
  }, [
    chain,
    condition,
    action,
    defaultWalletAddress,
    onConditionChange,
    onActionChange,
    pendingConditionType,
    pendingActionType,
    pendingActionProtocol,
    onPendingConditionHandled,
    onPendingActionHandled,
    setNodes,
  ]);

  // Edges follow node structure (react to the action node appearing),
  // independent of which path added it (drag, config, or "+ Add step").
  useEffect(() => {
    setEdges(actionNodeExists ? withActionEdges : conditionOnlyEdges);
  }, [actionNodeExists, setEdges]);

  function handleDragOver(e: DragEvent) {
    if (!e.dataTransfer.types.includes(PALETTE_DRAG_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }

  function handleDrop(e: DragEvent) {
    const raw = e.dataTransfer.getData(PALETTE_DRAG_MIME);
    if (!raw) return;
    e.preventDefault();
    const { kind, type, protocol } = JSON.parse(raw) as {
      kind: PaletteKind;
      type: string;
      protocol?: Protocol;
    };
    if (kind === "action") {
      pendingDropPosition.current = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    }
    onIntegrationDrop(kind, type, protocol);
  }

  return (
    <div
      className="h-full w-full"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        nodesConnectable={false}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{ style: { strokeWidth: 1.5 } }}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

// screenToFlowPosition (needed to place a dropped action node exactly where
// it was dropped, instead of a fixed spot) only works inside a
// ReactFlowProvider.
export function FlowEditor(props: FlowEditorProps) {
  return (
    <ReactFlowProvider>
      <FlowEditorInner {...props} />
    </ReactFlowProvider>
  );
}

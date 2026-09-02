"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { PlusIcon } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export interface AddStepNodeData extends Record<string, unknown> {
  disabled: boolean;
  onAdd: () => void;
}

export function AddStepNode({ data }: NodeProps) {
  const { disabled, onAdd } = data as unknown as AddStepNodeData;

  return (
    <>
      <Handle type="target" position={Position.Top} className="!border-none !bg-transparent" />
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              disabled={disabled}
              onClick={onAdd}
              className="nodrag border-border text-muted-foreground flex w-64 items-center justify-center gap-1.5 rounded-xl border border-dashed p-3 text-sm not-disabled:hover:border-primary/50 not-disabled:hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
            />
          }
        >
          <PlusIcon className="size-4" />
          Add step
        </TooltipTrigger>
        <TooltipContent>
          {disabled
            ? "Chained actions are coming soon, one action per luuper for now."
            : "Add an action to take when the trigger fires."}
        </TooltipContent>
      </Tooltip>
    </>
  );
}

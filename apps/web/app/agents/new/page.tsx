import { MonitorIcon } from "lucide-react";

import { FlowCanvas } from "@/components/agent-flow/flow-canvas";

export default function NewAgentPage() {
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center md:hidden">
        <MonitorIcon className="text-muted-foreground size-8" />
        <p className="font-medium">Best on desktop</p>
        <p className="text-muted-foreground max-w-xs text-sm">
          Building an agent needs more room than a phone screen gives —
          open this page on a desktop browser to continue.
        </p>
      </div>
      <div className="hidden min-h-0 flex-1 flex-col md:flex">
        <FlowCanvas />
      </div>
    </>
  );
}

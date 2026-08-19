"use client";

import { Button } from "@/components/ui/button";

export function ComingSoonForm({
  label,
  protocolName,
  onBack,
}: {
  label: string;
  protocolName?: string;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground rounded-lg border border-dashed border-border p-3 text-sm">
        {label}
        {protocolName ? ` on ${protocolName}` : ""} isn&apos;t live yet. It&apos;s on
        the roadmap, pick a different step for now.
      </p>
      <div>
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
      </div>
    </div>
  );
}

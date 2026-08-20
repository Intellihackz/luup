import { CheckIcon, ClockIcon, XIcon } from "lucide-react";
import type { executions } from "@luuup/db";
import type { Chain } from "@luuup/chain-adapters";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

type ExecutionRowData = typeof executions.$inferSelect;

const STATUS_META = {
  success: { label: "Success", variant: "default" as const, icon: CheckIcon },
  failed: { label: "Failed", variant: "destructive" as const, icon: XIcon },
  not_implemented: { label: "Not implemented", variant: "outline" as const, icon: ClockIcon },
  skipped_unsupported: { label: "Unsupported", variant: "outline" as const, icon: ClockIcon },
};

function explorerUrl(chain: Chain, signature: string) {
  if (chain === "xlayer-mainnet") return `https://web3.okx.com/explorer/x-layer/evm/tx/${signature}`;
  if (chain === "xlayer") return `https://web3.okx.com/explorer/x-layer-testnet/evm/tx/${signature}`;
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export function ExecutionRow({
  execution,
  chain,
}: {
  execution: ExecutionRowData;
  chain: Chain;
}) {
  const meta = STATUS_META[execution.status];
  const Icon = meta.icon;
  const observed = execution.observedValue as Record<string, unknown> | null;

  return (
    <Card className="flex flex-col gap-2 p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant={meta.variant} className="gap-1">
            <Icon className="size-3" />
            {meta.label}
          </Badge>
          {typeof observed?.dryRun === "boolean" && observed.dryRun && (
            <Badge variant="outline" className="text-[10px]">
              Dry run
            </Badge>
          )}
        </div>
        <span className="text-muted-foreground text-xs">
          {new Date(execution.executedAt).toLocaleString()}
        </span>
      </div>

      {observed?.conditionValue !== undefined && (
        <p className="text-muted-foreground text-xs">
          Observed value: <span className="text-foreground">{String(observed.conditionValue)}</span>
        </p>
      )}

      {typeof observed?.inAmount === "string" && typeof observed?.outAmount === "string" && (
        <p className="text-muted-foreground text-xs">
          Quote: {observed.inAmount} in → {observed.outAmount} out
        </p>
      )}

      {execution.errorMessage && (
        <p className="text-destructive text-xs">{execution.errorMessage}</p>
      )}

      {execution.txSignature && (
        <a
          href={explorerUrl(chain, execution.txSignature)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs underline underline-offset-2"
        >
          View transaction
        </a>
      )}
    </Card>
  );
}

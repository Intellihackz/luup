"use client";

import { useEffect, useState } from "react";
import { ArrowUpIcon, KeyIcon, SparklesIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { parseAgentDescription, type ChatTurn } from "@/lib/agent-chat/parse";
import type { AgentAction, AgentCondition, TriggerMode } from "@luuup/chain-adapters";

interface ParsedResult {
  condition: AgentCondition;
  action: AgentAction;
  triggerMode: TriggerMode;
  name: string | null;
  summary: string;
}

const EXAMPLES = [
  "If my health ratio drops below 1.3, repay it",
  "When ETH hits 4200, swap my USDT into WETH",
  "Every Monday at 9am, repay my Aave debt in full",
];

const API_KEY_STORAGE_KEY = "luuprs_anthropic_api_key";

export function AgentChat({
  ownerAddress,
  onConfirm,
}: {
  ownerAddress: string;
  onConfirm: (result: ParsedResult, sourcePrompt: string) => void;
}) {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [editingKey, setEditingKey] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<ParsedResult | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(API_KEY_STORAGE_KEY);
    if (stored) setApiKey(stored);
  }, []);

  function saveApiKey() {
    const trimmed = apiKeyInput.trim();
    if (!trimmed) return;
    localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    setApiKey(trimmed);
    setApiKeyInput("");
    setEditingKey(false);
  }

  async function submit(text: string) {
    if (!text || loading || !apiKey) return;
    setError(null);
    setPending(null);
    const history = turns;
    setTurns((t) => [...t, { role: "user", content: text }]);
    setInput("");
    setLoading(true);
    try {
      const result = await parseAgentDescription({ apiKey, message: text, history, ownerAddress });
      if (result.status === "error") {
        setError(result.message);
      } else if (result.status === "clarify") {
        setTurns((t) => [...t, { role: "assistant", content: result.question }]);
      } else {
        setTurns((t) => [...t, { role: "assistant", content: result.summary }]);
        setPending({
          condition: result.condition,
          action: result.action,
          triggerMode: result.triggerMode,
          name: result.name,
          summary: result.summary,
        });
      }
    } finally {
      setLoading(false);
    }
  }

  function handleConfirm() {
    if (!pending) return;
    const transcript = [...turns, { role: "assistant" as const, content: pending.summary }]
      .map((t) => `${t.role}: ${t.content}`)
      .join("\n");
    onConfirm(pending, transcript);
    setPending(null);
  }

  const needsKey = !apiKey || editingKey;

  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col py-6">
      <Card className="ring-1 ring-foreground/10 flex min-h-0 flex-1 flex-col shadow-sm">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <SparklesIcon className="text-muted-foreground size-4" />
          <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Describe your luuper
          </span>
          {apiKey && !editingKey && (
            <button
              type="button"
              onClick={() => setEditingKey(true)}
              className="text-muted-foreground hover:text-foreground ml-auto flex items-center gap-1 text-xs"
            >
              <KeyIcon className="size-3" />
              Change key
            </button>
          )}
        </div>

        {needsKey ? (
          <CardContent className="flex flex-1 flex-col justify-center gap-3 py-6">
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium">Add your Anthropic API key</p>
              <p className="text-muted-foreground text-xs">
                This runs straight from your browser to Anthropic&apos;s API —
                your key is stored only in this browser (localStorage) and
                never touches our servers. Get one at console.anthropic.com.
              </p>
            </div>
            <div className="flex gap-2">
              <Input
                type="password"
                placeholder="sk-ant-..."
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveApiKey();
                }}
              />
              <Button type="button" size="sm" onClick={saveApiKey} disabled={!apiKeyInput.trim()}>
                Save
              </Button>
            </div>
            {apiKey && editingKey && (
              <button
                type="button"
                onClick={() => setEditingKey(false)}
                className="text-muted-foreground hover:text-foreground self-start text-xs underline underline-offset-2"
              >
                Cancel
              </button>
            )}
          </CardContent>
        ) : (
          <>
            <CardContent className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-4">
              {turns.length === 0 && (
                <div className="flex flex-col gap-3">
                  <p className="text-muted-foreground text-sm">
                    Say what should trigger this luuper and what it should do.
                    I&apos;ll turn it into a config you can review before
                    it goes live.
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {EXAMPLES.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() => submit(example)}
                        className="border-border hover:bg-muted rounded-lg border px-3 py-2 text-left text-sm transition-colors"
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {turns.map((turn, i) => (
                <div key={i} className={cn("flex flex-col gap-1", turn.role === "user" ? "items-end" : "items-start")}>
                  <span className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
                    {turn.role === "user" ? "You" : "Luuper builder"}
                  </span>
                  <p
                    className={cn(
                      "max-w-[90%] rounded-lg px-3 py-2 text-sm",
                      turn.role === "user" ? "bg-muted" : "text-foreground"
                    )}
                  >
                    {turn.content}
                  </p>
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-1.5">
                  <span className="bg-muted-foreground/60 size-1.5 animate-bounce rounded-full [animation-delay:-0.3s]" />
                  <span className="bg-muted-foreground/60 size-1.5 animate-bounce rounded-full [animation-delay:-0.15s]" />
                  <span className="bg-muted-foreground/60 size-1.5 animate-bounce rounded-full" />
                </div>
              )}

              {pending && (
                <Card size="sm" className="ring-1 ring-foreground/10 bg-muted/40">
                  <CardContent className="flex flex-col gap-2.5">
                    <p className="text-sm font-medium">{pending.summary}</p>
                    <div>
                      <Badge variant="outline" className="text-[10px]">
                        {pending.triggerMode === "once" ? "Fires once" : "Repeats"}
                      </Badge>
                    </div>
                    <div className="flex gap-2 pt-0.5">
                      <Button type="button" size="sm" onClick={handleConfirm}>
                        Use this config
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setPending(null)}>
                        Keep editing
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {error && <p className="text-destructive text-xs">{error}</p>}
            </CardContent>

            <div className="flex items-center gap-2 border-t p-3">
              <Input
                placeholder="e.g. when ETH hits 4200, swap my USDT into WETH"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submit(input.trim());
                  }
                }}
                disabled={loading}
                className="border-none shadow-none focus-visible:ring-0"
              />
              <Button
                type="button"
                size="icon"
                onClick={() => submit(input.trim())}
                disabled={loading || !input.trim()}
              >
                <ArrowUpIcon className="size-4" />
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

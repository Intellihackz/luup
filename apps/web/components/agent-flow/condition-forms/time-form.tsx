"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TimeCondition } from "@luuup/chain-adapters";

interface TimeConditionFormProps {
  initial?: TimeCondition;
  onConfirm: (condition: TimeCondition) => void;
  onBack: () => void;
}

// Local datetime-local input <-> ISO string. datetime-local has no timezone,
// so this treats it as the browser's local time, same as a human reading it.
function toLocalInputValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TimeConditionForm({ initial, onConfirm, onBack }: TimeConditionFormProps) {
  const [scheduleType, setScheduleType] = useState<"at" | "interval">(
    initial?.scheduleType ?? "at"
  );
  const [atLocal, setAtLocal] = useState(toLocalInputValue(initial?.atIso ?? null));
  const [intervalValue, setIntervalValue] = useState(
    initial?.intervalSeconds ? String(Math.round(initial.intervalSeconds / 60)) : ""
  );

  const canConfirm =
    scheduleType === "at"
      ? atLocal.trim().length > 0
      : intervalValue.trim().length > 0 && Number(intervalValue) > 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label>Schedule</Label>
        <Select value={scheduleType} onValueChange={(v) => setScheduleType(v as "at" | "interval")}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="at">At a specific time</SelectItem>
            <SelectItem value="interval">On a repeating interval</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {scheduleType === "at" ? (
        <div className="flex flex-col gap-1.5">
          <Label>Date &amp; time</Label>
          <Input
            type="datetime-local"
            value={atLocal}
            onChange={(e) => setAtLocal(e.target.value)}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label>Every (minutes)</Label>
          <Input
            inputMode="numeric"
            placeholder="e.g. 60"
            value={intervalValue}
            onChange={(e) => setIntervalValue(e.target.value)}
          />
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        {scheduleType === "at"
          ? "Fires once the clock reaches this time — pair with \"Once\" trigger mode."
          : "Fires every time this many minutes pass since the last run — pair with \"Repeat\" trigger mode."}
      </p>
      <div className="flex justify-between pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!canConfirm}
          onClick={() =>
            onConfirm({
              type: "time",
              scheduleType,
              atIso: scheduleType === "at" ? new Date(atLocal).toISOString() : null,
              intervalSeconds: scheduleType === "interval" ? Number(intervalValue) * 60 : null,
            })
          }
        >
          Confirm step
        </Button>
      </div>
    </div>
  );
}

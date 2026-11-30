"use client";

import { useEffect, useRef, useState } from "react";
import { toolKey, toolLabel } from "@/lib/toolNumber";
import type { WearInspection } from "./WearAlertDemo";
import { usePopupDrag } from "./usePopupDrag";

const METRICS = [
  { key: "diameter", label: "Diameter wear" },
  { key: "length", label: "Tool length wear" },
] as const;

/**
 * Second popup: a new inspection image arrived. Shows available measured wear against the
 * prediction, then asks whether to do a second run.
 */
export function WearInspectionPopup({ inspection, onSecondRun, onDismiss, error }: {
  inspection: WearInspection | null | undefined;
  onSecondRun: (alertId: string) => void | Promise<unknown>;
  onDismiss: (alertId: string) => void;
  error?: string;
}) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const submitting = useRef<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const ready = inspection?.status === "result_ready" && inspection.image != null;
  const result = inspection?.result;
  const alertId = inspection?.alertId;
  const busy = !!alertId && busyId === alertId;
  const drag = usePopupDrag(alertId);

  useEffect(() => {
    if (!alertId || !ready) return;
    confirmRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && submitting.current !== alertId) onDismiss(alertId); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [alertId, ready, onDismiss]);

  if (!inspection || !ready) return null;
  const submit = async () => {
    if (submitting.current === inspection.alertId) return;
    const id = inspection.alertId;
    submitting.current = id;
    setBusyId(id);
    try { await onSecondRun(id); }
    finally {
      if (submitting.current === id) { submitting.current = null; setBusyId(null); }
    }
  };
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4">
      <div ref={drag.ref} style={drag.style} role="alertdialog" aria-modal="true" aria-busy={busy} aria-labelledby="wear-inspection-title" aria-describedby="wear-inspection-body"
        className="max-h-[calc(100dvh-2rem)] w-[min(92vw,26rem)] overflow-auto rounded-xl border border-[#3d8fd1]/50 bg-[#101a26] p-5 shadow-2xl shadow-black/60">
        <div {...drag.titleProps} className="min-w-0 cursor-move touch-none select-none">
          <h2 id="wear-inspection-title" className="text-sm font-semibold text-foreground">Laser inspection result</h2>
          <p className="text-[11px] text-[#8fa3b5]">
            {toolLabel(toolKey(inspection.toolNo))} · {new Date(inspection.image!.receivedAt).toLocaleString()}
          </p>
        </div>
        <ul id="wear-inspection-body" className="mt-3 space-y-1.5 text-xs">
          {METRICS.map(({ key, label }) => {
            return (
              <li key={key} className="rounded border border-[#2a3a4a] bg-[#0e1620] px-2.5 py-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[#c6d7e4]">{label}</span>
                  <span className="tabular-nums text-[#e6f1fa]">{result ? `${result.actual[key].toFixed(5)} mm` : "—"}</span>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-3 text-[11px] text-[#8fa3b5]">
                  {result && <span>Predicted {result.predicted[key].toFixed(5)} mm</span>}
                </div>
              </li>
            );
          })}
        </ul>
        {!result && <p className="mt-2 text-xs text-[#8fa3b5]">Waiting for measurement…</p>}
        <p className="mt-3 text-xs text-[#c6d7e4]">Do you want to perform rework?</p>
        {error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" disabled={busy} onClick={() => { if (submitting.current !== inspection.alertId) onDismiss(inspection.alertId); }}
            className="disabled:cursor-wait disabled:opacity-50 rounded border border-[#314254] px-3 py-1.5 text-xs text-[#8fa3b5] hover:text-[#c1d6e6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">
            Later
          </button>
          <button ref={confirmRef} type="button" disabled={busy} onClick={() => { void submit(); }}
            className="disabled:cursor-wait disabled:opacity-50 rounded border border-[#3d8fd1]/60 bg-[#23425b] px-3 py-1.5 text-xs font-semibold text-[#a5d8fa] hover:bg-[#2b5272] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">
            {busy ? "Submitting…" : "Yes, rework"}
          </button>
        </div>
      </div>
    </div>
  );
}

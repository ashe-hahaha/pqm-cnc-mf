"use client";

import { useEffect, useState } from "react";
import { useToolImage } from "@/lib/useToolImage";
import { useToolImageMode, LOCAL_TOOL_IMAGES } from "@/lib/toolImageMode";
import type { WearPrediction } from "./WearAlertDemo";
import { Panel } from "./Panel";

// Only healthy states are shown on the dashboard; disabled / unavailable / reconnecting stay silent.
const statusLabels: Record<string, string> = { connecting: "Connecting…", connected: "Waiting for new captures" };

/** Latest received capture, independent of the selected tool and camera timestamp order. */
export function ToolImageBlock({ history = [] }: { history?: readonly WearPrediction[] }) {
  const { image, status } = useToolImage();
  const { mode, trigger } = useToolImageMode();
  const local = mode === "local";
  const historical = [...history].reverse().find(point => point.measured);
  const initialPhoto = historical ? { machineId: historical.machineId, toolNo: historical.toolNo,
    timestampUtc: historical.timestampUtc, receivedAt: historical.timestampUtc, inspectionResult: null } : null;
  const displayImage = local ? trigger ?? initialPhoto : image;
  const imageUrl = local ? LOCAL_TOOL_IMAGES[trigger ? 1 : 0] : image?.imageUrl;
  const [expanded, setExpanded] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const label = displayImage ? `${displayImage.machineId} · Tool ${displayImage.toolNo}` : "Tool wear";
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [expanded]);
  const failed = imageUrl === failedUrl;
  const receivedAt = displayImage?.receivedAt ? new Date(displayImage.receivedAt) : null;
  return <>
    <Panel title="Tool condition photo" titleRight={<span role="status" className="text-[10px] text-[#8296a8]">{local ? "" : statusLabels[status] ?? ""}</span>}>
      <div className="flex min-h-[180px] flex-1 items-center justify-center overflow-hidden rounded-lg border border-dashed border-[#385064] bg-[#0a141e]">
        {imageUrl && !failed ? <button className="h-full w-full" onClick={() => setExpanded(true)} aria-label="Enlarge tool condition photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt={`${label} microscope capture`} className="max-h-[230px] w-full object-contain" onError={() => setFailedUrl(imageUrl!)} />
        </button> : <div className="p-6 text-center"><span className="text-3xl text-[#6294b3]">▧</span><p className="mt-3 text-sm text-[#bbcfde]">Waiting for microscope image…</p></div>}
      </div>
      <div className="mt-2 shrink-0 text-[11px] text-[#8296a8]">
        {displayImage ? <><p>{label} · Captured {new Date(displayImage.timestampUtc).toLocaleString()}</p>
          {!failed && receivedAt && Number.isFinite(receivedAt.getTime()) && (
            <p className="mt-1 text-[10px]">Received <time dateTime={receivedAt.toISOString()}>{receivedAt.toLocaleString()}</time></p>
          )}
          {!local && displayImage.inspectionResult && <p className="mt-1 text-[#bbcfde]">{displayImage.inspectionResult}</p>}
          <p className="mt-1 text-[10px]">Latest received capture · independent of selected tool</p></> : <p>The next valid capture will appear here automatically.</p>}
      </div>
    </Panel>
    {expanded && imageUrl && !failed && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-6" role="dialog" aria-modal="true" aria-label={`${label} inspection photo`} onClick={() => setExpanded(false)}>
      <button autoFocus className="absolute right-6 top-6 rounded-lg border border-[#314254] bg-[#152738] px-3 py-2 text-xs text-[#a6bacb]" onClick={() => setExpanded(false)}>Close photo ×</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl} alt={`${label} actual condition enlarged`} className="max-h-[85vh] max-w-full object-contain" />
    </div>}
  </>;
}

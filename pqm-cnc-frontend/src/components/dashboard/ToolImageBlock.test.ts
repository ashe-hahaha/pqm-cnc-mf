// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ToolImageBlock } from "./ToolImageBlock";
import { resetToolImageMode, setToolImageMode } from "@/lib/toolImageMode";
import { WearAlertPopover } from "./WearAlertDemo";

class FakeSource extends EventTarget {
  static instances: FakeSource[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  close = vi.fn();
  constructor(public url: string) { super(); FakeSource.instances.push(this); }
  send(event: string, data: unknown) { this.dispatchEvent(new MessageEvent(event, { data: JSON.stringify(data) })); }
}
let root: Root;
let host: HTMLDivElement;
const image = (sequence: number, tool = "167") => ({
  captureId: `00000000-0000-0000-0000-${String(sequence).padStart(12, "0")}`,
  machineId: "Makino_01", toolNo: tool, timestampUtc: "2026-11-03T09:20:20Z",
  receivedSequence: sequence, receivedAt: "2026-11-04T00:00:00Z", inspectionResult: "Checked",
  imageUrl: `/api/tool-images/00000000-0000-0000-0000-${String(sequence).padStart(12, "0")}/image`,
});
beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  FakeSource.instances = [];
  vi.stubGlobal("EventSource", FakeSource);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ image: null, status: { state: "connected" } }) }));
  host = document.createElement("div"); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(React.createElement(ToolImageBlock)));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setToolImageMode("live"); localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("shows any tool capture, replaces it on SSE, and ignores older snapshots", async () => {
  const source = FakeSource.instances[0];
  expect(host.textContent).toContain("Waiting for microscope image");
  await act(async () => source.send("image", image(1)));
  expect(host.querySelector("img")?.alt).toContain("Tool 167");
  await act(async () => source.send("image", image(2, "9")));
  expect(host.querySelector("img")?.alt).toContain("Tool 9");
  await act(async () => source.send("image", image(1)));
  expect(host.querySelector("img")?.alt).toContain("Tool 9");
  await act(async () => host.querySelector("button")!.click());
  expect(host.querySelector('[role="dialog"]')).not.toBeNull();
  await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  expect(host.querySelector('[role="dialog"]')).toBeNull();
});

it("retains the last image during disconnect and refreshes latest on reconnect", async () => {
  const source = FakeSource.instances[0];
  await act(async () => source.send("image", image(1)));
  await act(async () => source.onerror?.());
  expect(host.textContent).not.toContain("Connection lost");  // disconnects are not announced
  expect(host.querySelector("img")).not.toBeNull();
  vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: async () => ({ image: image(3), status: { state: "connected" } }) } as Response);
  await act(async () => source.onopen?.());
  expect(host.querySelector("img")?.src).toContain(image(3).imageUrl);
  expect(host.textContent).toContain("Waiting for new captures");
});


it("switches local photos only for fresh captures and resets without replaying the latest image", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-30T01:00:00Z"));
  const source = FakeSource.instances[0];
  await act(async () => source.send("image", image(100)));
  await act(async () => setToolImageMode("local"));
  expect(host.querySelector("img")?.getAttribute("src")).toBe("/tool-wear/image-1.png");
  expect(host.querySelector("time")).toBeNull();
  // A reconnect snapshot of a pre-existing capture is not a new receipt.
  await act(async () => source.send("image", image(100)));
  expect(host.querySelector("img")?.getAttribute("src")).toBe("/tool-wear/image-1.png");
  const fresh = { ...image(101), receivedAt: "2026-11-30T01:00:01Z" };
  await act(async () => source.send("image", fresh));
  expect(host.querySelector("img")?.getAttribute("src")).toBe("/tool-wear/image-2.png");
  expect(host.querySelector("time")?.dateTime).toBe("2026-11-30T01:00:01.000Z");
  await act(async () => { root.render(React.createElement("div")); });
  await act(async () => root.render(React.createElement(ToolImageBlock)));
  expect(host.querySelector("img")?.getAttribute("src")).toBe("/tool-wear/image-2.png");
  await act(async () => resetToolImageMode());
  expect(host.querySelector("img")?.getAttribute("src")).toBe("/tool-wear/image-1.png");
  const remountedSource = FakeSource.instances.at(-1)!;
  await act(async () => remountedSource.send("image", fresh));
  expect(host.querySelector("img")?.getAttribute("src")).toBe("/tool-wear/image-1.png");
  await act(async () => setToolImageMode("live"));
  expect(host.querySelector("img")?.getAttribute("src")).toContain(fresh.imageUrl);
});

it("provides the mode switch inside the beaker menu and handles missing local files", async () => {
  await act(async () => root.render(React.createElement(React.Fragment, null,
    React.createElement(WearAlertPopover, { snapshot: null }), React.createElement(ToolImageBlock))));
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Tool wear prediction"]')!.click());
  const toggle = host.querySelector<HTMLButtonElement>('[role="switch"][aria-label="Use local tool images"]')!;
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(localStorage.getItem("pqm.toolImage.mode")).toBe("local");
  await act(async () => host.querySelector("img")!.dispatchEvent(new Event("error")));
  expect(host.textContent).toContain("Waiting for microscope image");
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-checked")).toBe("false");
});


it("displays local photo one with the last historical measurement date and no local-mode label", async () => {
  const history = [{ machineId: "Makino_01", toolNo: "25", timestampUtc: "2026-11-26T01:00:00Z",
    index: 9, diameter: -0.121, length: -0.005, measured: { diameter: -0.1196, length: -0.0066 } },
    { machineId: "Makino_01", toolNo: "25", timestampUtc: "2026-11-30T01:00:00Z", index: 10, diameter: -0.1216, length: -0.0053 }];
  await act(async () => { setToolImageMode("local"); root.render(React.createElement(ToolImageBlock, { history })); });
  expect(host.querySelector("img")?.getAttribute("src")).toBe("/tool-wear/image-1.png");
  expect(host.textContent).not.toMatch(/local/i);
  expect(host.querySelector("time")?.dateTime).toBe("2026-11-26T01:00:00.000Z");
  expect(host.textContent).toContain("Tool 25");
  const resetHistory = history.slice(0, 1).map(point => ({ ...point, timestampUtc: "2026-11-27T01:00:00Z" }));
  await act(async () => { resetToolImageMode(); root.render(React.createElement(ToolImageBlock, { history: resetHistory })); });
  expect(host.querySelector("time")?.dateTime).toBe("2026-11-27T01:00:00.000Z");
});

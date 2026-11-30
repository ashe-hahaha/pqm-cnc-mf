// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { WearPredictionChart } from "./WearPredictionChart";

const point = (index: number, diameter: number, length: number, t: string) => ({
  machineId: "m", toolNo: "25", timestampUtc: t, index, diameter, length });

it("draws predicted lines, red points over threshold, threshold lines and measured markers", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(WearPredictionChart, {
    points: [point(1, 0.05, 0.02, "2026-11-11T00:00:00Z"), point(2, 0.35, 0.18, "2026-11-11T00:01:00Z")],
    thresholds: { diameter: 0.1, length: 999 },
    measured: [{ t: Date.parse("2026-11-11T00:00:30Z"), diameter: 0.2, length: null }],
    xMode: "time",
  })));
  const svg = host.querySelector('svg[role="img"]')!;
  expect(svg.textContent).toContain("D limit 0.10000 mm");
  expect(svg.textContent).not.toContain("L limit");
  expect(host.textContent).toContain("L threshold not set");
  expect(svg.querySelectorAll('circle[fill="#fb7185"]')).toHaveLength(1);
  expect([...svg.querySelectorAll("title")].filter(t => t.textContent?.startsWith("Measured "))).toHaveLength(1);
  const diameter = host.querySelector<HTMLButtonElement>('[aria-label="Toggle wear series"] button')!;
  await act(async () => diameter.click());
  expect(svg.querySelector('g[aria-label="Diameter wear"]')).toBeNull();
  expect(svg.querySelector('g[aria-label="Tool length wear"]')).not.toBeNull();
});

it("uses independent axes and keeps the length scale unchanged when diameter is hidden", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(WearPredictionChart, {
    points: [point(1, -0.1152, -0.0038, "2026-11-11T00:00:00Z"), point(9, -0.121, -0.005, "2026-11-23T00:00:00Z")],
    thresholds: { diameter: -0.121, length: -0.005 },
    measured: [{ t: Date.parse("2026-11-23T00:00:00Z"), diameter: -0.12098, length: -0.00499 }],
  })));
  const positions = (label: string) => [...host.querySelectorAll(`g[aria-label="${label}"] circle`)].map(node => Number(node.getAttribute("cy")));
  const diameter = positions("Diameter wear");
  const length = positions("Tool length wear");
  // Each small variation spans most of the plot, despite their very different absolute values.
  expect(Math.abs(diameter[0] - diameter[1])).toBeGreaterThan(100);
  expect(Math.abs(length[0] - length[1])).toBeGreaterThan(100);
  const left = host.querySelector('g[aria-label="Diameter wear Y axis"]')!;
  const right = host.querySelector('g[aria-label="Tool length wear Y axis"]')!;
  expect(left.textContent).toContain("Diameter (mm)");
  expect(right.textContent).toContain("Length (mm)");
  expect(left.textContent).not.toContain("0.00000");
  expect(right.textContent).not.toContain("0.00000");
  const toggle = host.querySelector<HTMLButtonElement>('[aria-label="Toggle wear series"] button')!;
  await act(async () => toggle.click());
  expect(host.querySelector('g[aria-label="Diameter wear Y axis"]')).toBeNull();
  expect(host.textContent).not.toContain("D limit");
  expect(positions("Tool length wear")).toEqual(length);
  await act(async () => root.unmount()); host.remove();
});

it("includes measurements and distant thresholds in their own axis and handles constant series", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(WearPredictionChart, {
    points: [point(1, -0.12, -0.004, "2026-11-11T00:00:00Z")],
    thresholds: { diameter: -0.2, length: 999 },
    measured: [{ t: Date.parse("2026-11-11T00:00:00Z"), diameter: -0.25, length: -0.004 }],
  })));
  const svg = host.querySelector("svg[role=img]")!;
  const rect = svg.querySelector("rect")!;
  const top = Number(rect.getAttribute("y"));
  const bottom = top + Number(rect.getAttribute("height"));
  for (const circle of svg.querySelectorAll('g[aria-label] circle')) {
    const cy = Number(circle.getAttribute("cy"));
    expect(cy).toBeGreaterThan(top);
    expect(cy).toBeLessThan(bottom);
  }
  const measured = svg.querySelector('title')!.parentElement!;
  const markerY = Number(measured.getAttribute("d")!.match(/^M[^,]+,([^ ]+)/)![1]) + 5;
  expect(markerY).toBeGreaterThan(top);
  expect(markerY).toBeLessThan(bottom);
  expect(svg.innerHTML).not.toMatch(/NaN|Infinity/);
  await act(async () => root.unmount()); host.remove();
});

it("marks only the tenth negative wear prediction as exceeding its lower limit", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(WearPredictionChart, {
    points: [point(9, -0.121, -0.005, "2026-11-23T00:00:00Z"), point(10, -0.1216, -0.0053, "2026-11-27T00:00:00Z")],
    thresholds: { diameter: -0.121, length: -0.005 },
  })));
  expect(host.textContent).toContain("D limit -0.12100 mm");
  expect(host.querySelectorAll('circle[fill="#fb7185"]')).toHaveLength(2);
  await act(async () => root.unmount()); host.remove();
});

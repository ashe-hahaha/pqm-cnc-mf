// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { requestSecondRun } from "./WearAlertDemo";
const response = (status: string, alertId: string) => ({ ok: true, json: async () => ({ status, alertId }) }) as Response;
afterEach(() => vi.unstubAllGlobals());

it("shares one HTTP submission across concurrent callers", async () => {
  let complete!: (value: Response) => void;
  const fetcher = vi.fn(() => new Promise<Response>(resolve => { complete = resolve; }));
  vi.stubGlobal("fetch", fetcher);
  const a = requestSecondRun("concurrent");
  const b = requestSecondRun("concurrent");
  expect(a).toBe(b);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]).toBeDefined();
  complete(response("second_run_requested", "concurrent"));
  expect((await a)?.status).toBe("second_run_requested");
});

it("reconciles a lost HTTP response without resending the command", async () => {
  const fetcher = vi.fn().mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
    .mockResolvedValueOnce(response("second_run_requested", "lost"));
  vi.stubGlobal("fetch", fetcher);
  expect((await requestSecondRun("lost"))?.status).toBe("second_run_requested");
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[0][1].method).toBe("POST");
  expect(fetcher.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  expect(fetcher.mock.calls[1][0]).toMatch(/inspections\/lost$/);
  expect(fetcher.mock.calls[1][1].method).toBeUndefined();
});

it("checks an uncertain result before allowing a later retry", async () => {
  const fetcher = vi.fn().mockRejectedValueOnce(new Error("lost POST"))
    .mockRejectedValueOnce(new Error("lost GET"));
  vi.stubGlobal("fetch", fetcher);
  expect(await requestSecondRun("unknown")).toBeNull();
  fetcher.mockResolvedValueOnce(response("second_run_requested", "unknown"));
  expect((await requestSecondRun("unknown"))?.status).toBe("second_run_requested");
  expect(fetcher.mock.calls.filter(call => call[1]?.method === "POST")).toHaveLength(1);
});

it("allows retry only after the backend confirms the task is still ready", async () => {
  const fetcher = vi.fn().mockRejectedValueOnce(new Error("lost POST"))
    .mockResolvedValueOnce(response("result_ready", "retry"));
  vi.stubGlobal("fetch", fetcher);
  expect(await requestSecondRun("retry")).toBeNull();
  fetcher.mockResolvedValueOnce(response("second_run_requested", "retry"));
  expect((await requestSecondRun("retry"))?.status).toBe("second_run_requested");
  expect(fetcher.mock.calls.filter(call => call[1]?.method === "POST")).toHaveLength(2);
});

import { act, renderHook } from "@testing-library/react";
import useSettingsForm from "./useSettingsForm";

test("edits survive failed saves, slow resets and stale status timers", async () => {
  jest.useFakeTimers();
  let finish;
  const adapter = {
    defaults: { alerts: true, tips: false },
    load: async () => ({ alerts: false }),
    save: jest.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({}),
    reset: () => new Promise(resolve => { finish = resolve; }),
  };
  const { result, unmount } = renderHook(() => useSettingsForm(adapter));
  await act(async () => {});
  expect(result.current.settings.alerts).toBe(false);
  act(() => result.current.toggle("alerts"));
  await act(() => result.current.saveSettings());
  expect(result.current.saveStatus).toBe("error");
  expect(result.current.settings.alerts).toBe(true);
  act(() => jest.advanceTimersByTime(2000));
  await act(() => result.current.saveSettings());
  act(() => jest.advanceTimersByTime(1500));
  expect(result.current.saveStatus).toBe("success");
  act(() => jest.advanceTimersByTime(1500));
  expect(result.current.saveStatus).toBeNull();
  let reset;
  act(() => { reset = result.current.handleReset(); });
  act(() => result.current.toggle("tips"));
  await act(async () => { finish({ alerts: false, tips: false }); await reset; });
  expect(result.current.settings).toEqual({ alerts: false, tips: true });
  expect(result.current.saveStatus).toBeNull();
  unmount();
  jest.useRealTimers();
});

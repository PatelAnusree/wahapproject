import { act, renderHook } from "@testing-library/react";
import { useAutosave } from "./useAutosave";

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => ([resolve, reject] = [a, b]));
  return { promise, resolve, reject };
};
const start = (send) =>
  renderHook(({ doc }) => useAutosave(doc, 1, send), { initialProps: { doc: "v1" } });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("waits for a pause, then saves changes one at a time with the right revision", async () => {
  const calls = [deferred(), deferred()];
  const send = jest.fn((_doc, revision) => calls[revision - 1].promise);
  const { result, rerender } = start(send);
  rerender({ doc: "v2" });
  rerender({ doc: "v3" });
  expect(send).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(1000));
  expect(send.mock.calls).toEqual([["v3", 1]]);

  rerender({ doc: "v4" });
  await act(async () => jest.advanceTimersByTime(1000));
  expect(send).toHaveBeenCalledTimes(1);
  await act(async () => calls[0].resolve({ revision: 2 }));
  expect(send.mock.calls[1]).toEqual(["v4", 2]);
  await act(async () => calls[1].resolve({ revision: 3 }));
  expect(result.current.status).toBe("saved");
  expect(result.current.getRevision()).toBe(3);
});

test("saves requested during another save never overlap it", async () => {
  const calls = [deferred(), deferred()];
  const send = jest.fn((_doc, revision) => calls[revision - 1].promise);
  const { result, rerender } = start(send);
  rerender({ doc: "v2" });
  const waiting = [];
  const save = () => act(async () => void waiting.push(result.current.flush()));
  await save();
  await save();
  rerender({ doc: "v3" });
  await save();
  expect(send.mock.calls).toEqual([["v2", 1]]);
  await act(async () => calls[0].resolve({ revision: 2 }));
  expect(send.mock.calls).toEqual([["v2", 1], ["v3", 2]]);
  await act(async () => calls[1].resolve({ revision: 3 }));
  expect(await Promise.all(waiting)).toEqual([true, true, true]);
});

test("a failed save can be retried", async () => {
  const send = jest.fn().mockRejectedValueOnce({ request: {} }).mockResolvedValueOnce({ revision: 2 });
  const { result, rerender } = start(send);
  rerender({ doc: "v2" });
  await act(async () => jest.advanceTimersByTime(1000));
  expect(result.current.status).toBe("error");
  await act(async () => result.current.flush());
  expect(result.current.status).toBe("saved");
});

test("a conflict stops saving until it is resolved", async () => {
  const send = jest.fn().mockRejectedValueOnce({ response: { status: 409, data: { message: "Changed" } } }).mockResolvedValue({ revision: 9 });
  const { result, rerender } = start(send);
  rerender({ doc: "v2" });
  await act(async () => jest.advanceTimersByTime(1000));
  rerender({ doc: "v3" });
  await act(async () => jest.advanceTimersByTime(5000));
  expect(result.current.status).toBe("conflict");
  expect(send).toHaveBeenCalledTimes(1);

  await act(async () => {
    result.current.adopt(8, null);
    await result.current.flush();
  });
  expect(send.mock.calls[1]).toEqual(["v3", 8]);
  expect(result.current.status).toBe("saved");
});

test("unsaved work is sent when the editor closes", async () => {
  const send = jest.fn().mockResolvedValue({ revision: 2 });
  const { rerender, unmount } = start(send);
  rerender({ doc: "v2" });
  unmount();
  await act(async () => {});
  expect(send.mock.calls).toEqual([["v2", 1]]);
});

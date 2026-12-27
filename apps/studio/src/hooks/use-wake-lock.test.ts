import { describe, expect, it, vi } from "vitest";
import { keepScreenOn, type WakeEnv } from "@/hooks/use-wake-lock";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function fakeEnv(request?: () => Promise<{ release: () => Promise<void> }>) {
  let listener: (() => void) | null = null;
  const releases: ReturnType<typeof vi.fn>[] = [];
  const ask = vi.fn(
    request ??
      (async () => {
        const release = vi.fn(async () => {});
        releases.push(release);
        return { release };
      }),
  );
  const document = {
    visibilityState: "visible" as DocumentVisibilityState,
    addEventListener: (_: string, fn: () => void) => void (listener = fn),
    removeEventListener: () => void (listener = null),
  };
  const env = { wakeLock: { request: ask }, document } as unknown as WakeEnv;
  return {
    env,
    ask,
    releases,
    show(state: DocumentVisibilityState) {
      document.visibilityState = state;
      listener?.();
    },
  };
}

describe("tela ligada no modo gravação", () => {
  it("pede ao abrir, de novo quando a aba volta, e solta ao fechar", async () => {
    const fake = fakeEnv();
    const available = vi.fn();
    const stop = keepScreenOn(fake.env, available);
    await settle();
    fake.show("hidden");
    await settle();
    expect(fake.ask).toHaveBeenCalledTimes(1);
    fake.show("visible");
    await settle();
    expect(fake.ask).toHaveBeenCalledTimes(2);
    stop();
    expect(fake.releases.map((r) => r.mock.calls.length)).toEqual([1, 1]);
    expect(available).toHaveBeenLastCalledWith(true);
  });

  it("solta o pedido que chega depois de fechar", async () => {
    const release = vi.fn(async () => {});
    const fake = fakeEnv(async () => ({ release }));
    keepScreenOn(fake.env, vi.fn())();
    await settle();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("avisa quando o aparelho não sabe ou recusa", async () => {
    const available = vi.fn();
    keepScreenOn({ document: fakeEnv().env.document }, available);
    expect(available).toHaveBeenLastCalledWith(false);

    const refused = vi.fn();
    keepScreenOn(fakeEnv(() => Promise.reject(new Error("NotAllowedError"))).env, refused);
    await settle();
    expect(refused).toHaveBeenLastCalledWith(false);
  });
});

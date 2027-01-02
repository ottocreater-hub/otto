import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECK_EVERY_MS,
  CHECK_ON_RETURN_MS,
  desktopArch,
  isOlderVersion,
  isPutOff,
  LATER_MS,
  NO_RELEASE,
  readLater,
  readLatest,
  releaseVersion,
  showsUpdates,
  updateFor,
  watchRelease,
  type LatestRelease,
} from "./version";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
const app = (os: string, version: string, arch?: string) =>
  `${os} OttoDesktop/${version}${arch ? ` OttoArch/${arch}` : ""}`;

const published: LatestRelease = { version: "0.5.0", files: ["macArm", "macIntel", "windows"] };

describe("versões", () => {
  it("compara número a número", () => {
    expect(isOlderVersion("0.9.0", "0.10.0")).toBe(true);
    expect(isOlderVersion("1.0.0", "1.0.0")).toBe(false);
    expect(isOlderVersion("1.0.1", "1.0.0")).toBe(false);
  });

  it.each([
    ["app-v0.5.0", "0.5.0"],
    ["v0.5.0", null],
    ["app-v0.5", null],
    ["app-v0.5.0-beta", null],
    [undefined, null],
  ])("marca %s", (tag, version) => {
    expect(releaseVersion(tag)).toBe(version);
  });

  it("lê a resposta do /desktop/latest e recusa a estranha", () => {
    expect(readLatest(published)).toEqual(published);
    expect(readLatest({ version: "0.5.0", files: ["windows", "outro", 1] })).toEqual({
      version: "0.5.0",
      files: ["windows"],
    });
    expect(readLatest({ version: null, files: [] })).toEqual(NO_RELEASE);
    for (const weird of [null, "x", {}, { version: "nova", files: [] }, { version: "0.5.0" }]) {
      expect(readLatest(weird)).toBeNull();
    }
  });
});

describe("quem recebe o aviso", () => {
  it("só o aplicativo 0.4.0 ou mais, no Mac ou no Windows", () => {
    expect(showsUpdates(app(MAC, "0.4.0", "arm64"))).toBe(true);
    expect(showsUpdates(app(WIN, "1.2.0"))).toBe(true);
    expect(showsUpdates(app(MAC, "0.3.0"))).toBe(false);
    expect(showsUpdates(MAC)).toBe(false);
    expect(showsUpdates(app("Mozilla/5.0 (X11; Linux x86_64)", "0.4.0"))).toBe(false);
  });

  it("processador do user agent", () => {
    expect(desktopArch(app(MAC, "0.4.0", "arm64"))).toBe("arm64");
    expect(desktopArch(app(MAC, "0.4.0", "x64"))).toBe("x64");
    expect(desktopArch(app(MAC, "0.4.0"))).toBeNull();
    expect(desktopArch(app(MAC, "0.4.0", "x86"))).toBeNull();
  });

  it.each([
    [app(MAC, "0.4.0", "arm64"), "macArm", true],
    [app(MAC, "0.4.0", "x64"), "macIntel", true],
    [app(WIN, "0.4.0", "x64"), "windows", false],
  ])("arquivo certo: %s", (userAgent, file, mac) => {
    expect(updateFor(userAgent, published)).toEqual({ version: "0.5.0", file, mac });
  });

  // Não existe instalador arm64 para Windows: lá vale sempre o x64, seja qual for o processador anunciado.
  it("Windows com processador ARM recebe o instalador x64", () => {
    expect(updateFor(app(WIN, "0.4.0", "arm64"), published)).toEqual({
      version: "0.5.0",
      file: "windows",
      mac: false,
    });
    expect(updateFor(app(WIN, "0.4.0"), published)?.file).toBe("windows");
  });

  it("nada com versão igual ou menor, sem arquivo, sem processador ou sem publicação", () => {
    const mac = app(MAC, "0.4.0", "arm64");
    expect(updateFor(app(MAC, "0.5.0", "arm64"), published)).toBeNull();
    expect(updateFor(app(MAC, "0.6.0", "arm64"), published)).toBeNull();
    expect(updateFor(mac, { version: "0.5.0", files: ["windows"] })).toBeNull();
    expect(updateFor(app(MAC, "0.4.0"), published)).toBeNull();
    expect(updateFor(mac, NO_RELEASE)).toBeNull();
    expect(updateFor(MAC, published)).toBeNull();
  });
});

describe("fechar por 7 dias", () => {
  const later = { version: "0.5.0", at: 1000 };

  it("esconde a mesma versão por 7 dias; uma mais nova aparece na hora", () => {
    expect(isPutOff(later, "0.5.0", 1000 + LATER_MS - 1)).toBe(true);
    expect(isPutOff(later, "0.5.0", 1000 + LATER_MS)).toBe(false);
    expect(isPutOff(later, "0.6.0", 1001)).toBe(false);
    expect(isPutOff(null, "0.5.0", 1001)).toBe(false);
  });

  it("o que está guardado no aparelho e não se entende é ignorado", () => {
    expect(readLater(JSON.stringify(later))).toEqual(later);
    for (const raw of [null, "", "x", "null", '{"version":"0.5.0"}', '{"version":1,"at":2}']) {
      expect(readLater(raw)).toBeNull();
    }
  });
});

describe("quando perguntar pela versão", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function setup() {
    const load = vi.fn();
    const doc = Object.assign(new EventTarget(), {
      visibilityState: "visible" as DocumentVisibilityState,
    });
    const win = new EventTarget();
    const stop = watchRelease(load, doc, win);
    return { load, doc, win, stop };
  }

  it("ao abrir e a cada 6 horas", () => {
    const { load } = setup();
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(CHECK_EVERY_MS * 2);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("na volta da janela, só depois de 1 hora", () => {
    const { load, doc, win } = setup();
    win.dispatchEvent(new Event("focus"));
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(CHECK_ON_RETURN_MS + 1);
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(load).toHaveBeenCalledTimes(1);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    win.dispatchEvent(new Event("focus"));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("parar desliga o relógio e os eventos", () => {
    const { load, win, stop } = setup();
    stop();
    vi.advanceTimersByTime(CHECK_EVERY_MS);
    win.dispatchEvent(new Event("focus"));
    expect(load).toHaveBeenCalledTimes(1);
  });
});

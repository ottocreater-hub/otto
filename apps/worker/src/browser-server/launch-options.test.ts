import { describe, expect, it } from "vitest";
import {
  assertSafeLaunchOptions,
  buildLaunchServerOptions,
  EXTRA_CHROMIUM_ARGS,
} from "./launch-options.js";

const config = {
  bindHost: "172.31.60.2",
  port: 9323,
  wsPath: "b".repeat(43),
  proxyUrl: "http://172.31.70.2:3128",
};

describe("buildLaunchServerOptions", () => {
  it("monta exatamente as opções do plano 5.3", () => {
    expect(buildLaunchServerOptions(config)).toEqual({
      host: "172.31.60.2",
      port: 9323,
      wsPath: "b".repeat(43),
      allowedHosts: ["172.31.60.2:9323"],
      headless: true,
      chromiumSandbox: true,
      proxy: { server: "http://172.31.70.2:3128", bypass: "<-loopback>" },
      args: ["--force-webrtc-ip-handling-policy=disable_non_proxied_udp"],
    });
  });

  it("nunca usa --no-sandbox e sempre liga chromiumSandbox", () => {
    const options = buildLaunchServerOptions(config);
    expect(options.chromiumSandbox).toBe(true);
    expect(options.args.join(" ")).not.toContain("no-sandbox");
    expect(EXTRA_CHROMIUM_ARGS.join(" ")).not.toContain("sandbox");
  });

  it("não define ignoreDefaultArgs nem executablePath", () => {
    const options = buildLaunchServerOptions(config) as unknown as Record<string, unknown>;
    expect(options).not.toHaveProperty("ignoreDefaultArgs");
    expect(options).not.toHaveProperty("executablePath");
  });

  it("coloca IPv6 entre colchetes no Host permitido", () => {
    expect(buildLaunchServerOptions({ ...config, bindHost: "fd00:1::2" }).allowedHosts).toEqual([
      "[fd00:1::2]:9323",
    ]);
  });
});

describe("assertSafeLaunchOptions", () => {
  const good = buildLaunchServerOptions(config);

  it.each([
    ["host 0.0.0.0", { host: "0.0.0.0" }],
    ["host ::", { host: "::" }],
    ["host localhost", { host: "localhost" }],
    ["host 127.0.0.1", { host: "127.0.0.1" }],
    ["host ::1", { host: "::1" }],
    ["bypass vazio", { proxy: { server: "http://172.31.70.2:3128", bypass: "" } }],
    [
      "bypass com domínio",
      { proxy: { server: "http://172.31.70.2:3128", bypass: "<-loopback>,.com" } },
    ],
    ["--no-sandbox", { args: ["--no-sandbox"] }],
    ["--disable-setuid-sandbox", { args: ["--disable-setuid-sandbox"] }],
    ["--disable-web-security", { args: ["--disable-web-security"] }],
    ["--no-proxy-server", { args: ["--no-proxy-server"] }],
    ["--proxy-bypass-list", { args: ["--proxy-bypass-list=*"] }],
    ["--remote-debugging-port", { args: ["--remote-debugging-port=9222"] }],
  ])("recusa %s", (_name, patch) => {
    expect(() => assertSafeLaunchOptions({ ...good, ...patch } as typeof good)).toThrow();
  });

  it("recusa chromiumSandbox falso", () => {
    expect(() =>
      assertSafeLaunchOptions({ ...good, chromiumSandbox: false as unknown as true }),
    ).toThrow();
  });
});

import type { BrowserServerConfig } from "./config.js";

/** Flags que nunca podem aparecer nos argumentos do Chromium (plano 7.4 D-4, SSRF-I-127). */
const FORBIDDEN_ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-web-security",
  "--disable-site-isolation-trials",
  "--allow-running-insecure-content",
  "--proxy-server",
  "--proxy-bypass-list",
  "--no-proxy-server",
  "--remote-debugging-address",
  "--remote-debugging-port",
] as const;

/** Só a política de WebRTC vai como argumento extra; o resto é padrão do Playwright. */
export const EXTRA_CHROMIUM_ARGS = [
  "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
] as const;

export interface LaunchServerOptions {
  host: string;
  port: number;
  wsPath: string;
  allowedHosts: string[];
  headless: true;
  chromiumSandbox: true;
  proxy: { server: string; bypass: string };
  args: string[];
}

export function buildLaunchServerOptions(config: BrowserServerConfig): LaunchServerOptions {
  const hostHeader = config.bindHost.includes(":") ? `[${config.bindHost}]` : config.bindHost;
  const options: LaunchServerOptions = {
    host: config.bindHost,
    port: config.port,
    wsPath: config.wsPath,
    // Defesa extra contra DNS rebinding: o `Host` precisa ser exatamente o IP:porta da rede control.
    allowedHosts: [`${hostHeader}:${config.port}`],
    headless: true,
    chromiumSandbox: true,
    // `<-loopback>` tira o bypass implícito do Chromium: 127.0.0.1, localhost e [::1] passam pelo proxy,
    // que os nega. Sem isso a página alcançaria o próprio browser-server.
    proxy: { server: config.proxyUrl, bypass: "<-loopback>" },
    args: [...EXTRA_CHROMIUM_ARGS],
  };
  assertSafeLaunchOptions(options);
  return options;
}

export function assertSafeLaunchOptions(options: LaunchServerOptions): void {
  if (options.chromiumSandbox !== true) throw new Error("chromiumSandbox precisa ser true");
  if (options.host === "0.0.0.0" || options.host === "::" || options.host === "localhost") {
    throw new Error("host de bind inseguro");
  }
  if (options.host.startsWith("127.") || options.host === "::1")
    throw new Error("host de bind em loopback");
  if (options.proxy.bypass !== "<-loopback>")
    throw new Error("o bypass do proxy precisa ser exatamente <-loopback>");
  for (const arg of options.args) {
    const name = arg.split("=")[0] ?? arg;
    if ((FORBIDDEN_ARGS as readonly string[]).includes(name))
      throw new Error(`argumento proibido: ${name}`);
  }
}

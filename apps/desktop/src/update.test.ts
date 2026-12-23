import { describe, expect, it } from "vitest";
import { assetName, downloadUrl, findNewerVersion, newerVersion } from "./update";

describe("aviso de versão nova", () => {
  it("compara as versões por número", () => {
    expect(newerVersion({ tag_name: "app-v0.10.0" }, "0.9.3")).toBe("0.10.0");
    expect(newerVersion({ tag_name: "app-v1.0.0" }, "0.9.3")).toBe("1.0.0");
    expect(newerVersion({ tag_name: "app-v0.1.0" }, "0.1.0")).toBeNull();
    expect(newerVersion({ tag_name: "app-v0.0.9" }, "0.1.0")).toBeNull();
  });

  it("ignora respostas que não são de uma versão do aplicativo", () => {
    for (const release of [null, "x", {}, { tag_name: 2 }, { tag_name: "v9.0.0" }]) {
      expect(newerVersion(release, "0.1.0")).toBeNull();
    }
    expect(newerVersion({ tag_name: "app-v9.0.0-beta" }, "0.1.0")).toBeNull();
  });

  it("fica quieto quando o GitHub falha", async () => {
    const offline = () => Promise.reject(new Error("offline"));
    const missing = () => Promise.resolve(new Response("{}", { status: 404 }));
    const html = () => Promise.resolve(new Response("<html>", { status: 200 }));
    for (const fetchImpl of [offline, missing, html]) {
      expect(await findNewerVersion("0.1.0", fetchImpl)).toBeNull();
    }
  });

  it("encontra a versão nova", async () => {
    const ok = () => Promise.resolve(Response.json({ tag_name: "app-v0.2.0" }));
    expect(await findNewerVersion("0.1.0", ok)).toBe("0.2.0");
  });

  it("baixa pelos nomes fixos", () => {
    expect(assetName("darwin", "arm64")).toBe("Otto-mac-arm64.dmg");
    expect(assetName("darwin", "x64")).toBe("Otto-mac-x64.dmg");
    expect(assetName("win32", "x64")).toBe("Otto-windows-x64.exe");
    expect(assetName("linux", "x64")).toBeNull();
    expect(downloadUrl("Otto-mac-x64.dmg")).toBe(
      "https://github.com/ottocreater-hub/otto/releases/latest/download/Otto-mac-x64.dmg",
    );
  });
});

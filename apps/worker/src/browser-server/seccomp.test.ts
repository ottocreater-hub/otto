import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "seccomp");
const read = (name: string) => readFileSync(join(dir, name), "utf8");

interface Rule {
  names: string[];
  action: string;
  [key: string]: unknown;
}
interface Profile {
  defaultAction: string;
  syscalls: Rule[];
  [key: string]: unknown;
}

describe("perfil seccomp do browser", () => {
  const upstream = JSON.parse(read("chromium.upstream.json")) as Profile;
  const derived = JSON.parse(read("chromium.json")) as Profile;

  it("o upstream está intacto (SHA-256 registrado no README)", () => {
    const sha = createHash("sha256").update(read("chromium.upstream.json")).digest("hex");
    expect(read("README.md")).toContain(sha);
  });

  it("a derivada é o upstream mais uma única regra que libera chroot", () => {
    expect(derived.defaultAction).toBe("SCMP_ACT_ERRNO");
    expect({ ...derived, syscalls: derived.syscalls.slice(0, -1) }).toEqual(upstream);
    const extra = derived.syscalls[derived.syscalls.length - 1];
    expect(extra).toMatchObject({ names: ["chroot"], action: "SCMP_ACT_ALLOW" });
    expect(Object.keys(extra ?? {}).sort()).toEqual(["action", "comment", "names"]);
  });

  it("não libera nada além do upstream para mount, ptrace, bpf e kexec sem capability", () => {
    for (const name of ["mount", "ptrace", "bpf", "kexec_load", "init_module"]) {
      const unconditional = derived.syscalls.filter(
        (r) =>
          r.action === "SCMP_ACT_ALLOW" && r.names.includes(name) && !r["includes"] && !r["args"],
      );
      const upstreamUnconditional = upstream.syscalls.filter(
        (r) =>
          r.action === "SCMP_ACT_ALLOW" && r.names.includes(name) && !r["includes"] && !r["args"],
      );
      expect(unconditional.length).toBe(upstreamUnconditional.length);
    }
  });
});

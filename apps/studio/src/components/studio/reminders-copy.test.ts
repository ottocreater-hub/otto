import { describe, expect, it } from "vitest";
import { deviceOf, reminderState, type Permission } from "@/lib/reminders/notify";
import { REMINDER_COPY } from "./reminders-copy";
import en from "../../../messages/en.json";

const UA = {
  chromeMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0 Safari/537.36",
  appMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0 OttoDesktop/0.3.0",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Mobile/15E148",
};

const copyFor = (ua: string, on: boolean, permission: Permission) =>
  REMINDER_COPY[reminderState(deviceOf(ua, 0), { on, asking: false, permission })];

describe("textos do diálogo de lembretes", () => {
  it("todo texto citado existe", () => {
    const keys = Object.values(REMINDER_COPY).flatMap((c) => [...c.box, ...c.status]);
    for (const key of keys) expect(en.studio.reminders).toHaveProperty(key);
  });

  it("no app do Mac não afirma que o aviso aparece, mesmo com permissão 'granted'", () => {
    const copy = copyFor(UA.appMac, true, "granted");
    expect(copy.status).toEqual(["systemMac", "macFirst"]);
    expect(copy.status).not.toContain("system");
    expect(copy.test).toBe(true);
  });

  it("navegador: aviso e teste só com permissão", () => {
    expect(copyFor(UA.chromeMac, true, "granted")).toMatchObject({
      status: ["system"],
      test: true,
    });
    expect(copyFor(UA.chromeMac, true, "denied")).toMatchObject({
      status: ["blocked"],
      warning: true,
    });
    expect(copyFor(UA.chromeMac, true, "denied").test).toBeUndefined();
    expect(copyFor(UA.chromeMac, false, "granted")).toEqual({ box: ["needsOpen"], status: [] });
  });

  it("celular: só dentro do Otto, sem teste", () => {
    expect(copyFor(UA.iphone, true, "granted")).toEqual({
      box: ["needsScreen"],
      status: ["insideOnly"],
    });
  });
});

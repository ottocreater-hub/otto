import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ptBR from "../../../messages/pt-BR.json";
import { WHATS_NEW } from "@/lib/whats-new/entries";

const notices = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/components/notices/notices-provider", () => ({ useNotices: () => notices.value }));

import { UpdateCard } from "./update-card";
import { WhatsNewCard } from "./whats-new-card";

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );

const value = (over: Record<string, unknown>) => ({
  update: { version: "0.5.0", file: "macArm", mac: true },
  card: null,
  downloaded: false,
  news: WHATS_NEW[0],
  ...over,
});

beforeEach(() => {
  notices.value = value({});
});

describe("cards", () => {
  it("nada sem a vez deles, nem fora do provedor", () => {
    expect(render(<UpdateCard place="sidebar" />)).toBe("");
    expect(render(<WhatsNewCard />)).toBe("");
    notices.value = null;
    expect(render(<UpdateCard place="today" />)).toBe("");
    expect(render(<WhatsNewCard />)).toBe("");
  });

  it("versão nova: o link baixa o arquivo deste computador", () => {
    notices.value = value({ card: "update" });
    const html = render(<UpdateCard place="sidebar" />);
    expect(html).toContain("releases/latest/download/Otto-mac-arm64.dmg");
    expect(html).toContain(ptBR.studio.appUpdate.title);
  });

  it("novidades: um título por item, em duas colunas", () => {
    notices.value = value({ card: "whatsNew" });
    const html = render(<WhatsNewCard />);
    for (const item of Object.values(ptBR.studio.whatsNew.entries["2026-12-28"])) {
      expect(html).toContain(item.title);
    }
    expect(html).toContain("sm:grid-cols-2");
  });

  it("entrar com o Google: uma coluna, mascote e texto também no celular", () => {
    notices.value = value({ card: "whatsNew", news: WHATS_NEW[1] });
    const html = render(<WhatsNewCard />);
    expect(html).toContain(ptBR.studio.whatsNew.entries["2027-01-01"].google.text);
    expect(html).toContain("otto4-hero");
    expect(html).not.toContain("sm:grid-cols-2");
    expect(html).not.toContain("max-sm:hidden");
  });
});

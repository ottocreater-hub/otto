"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { focusScreenTitle, focusVisible } from "@/components/notices/focus";
import { InstallDialog } from "@/components/notices/install-dialog";
import { WhatsNewDialog } from "@/components/notices/whats-new-dialog";
import { useOnboarding } from "@/components/onboarding/onboarding-provider";
import {
  isPutOff,
  readLater,
  readLatest,
  showsUpdates,
  updateFor,
  watchRelease,
  type Later,
  type LatestRelease,
  type Update,
} from "@/lib/desktop/version";
import { noticeToShow, type Notice } from "@/lib/notices";
import { markWhatsNewSeen } from "@/lib/whats-new/actions";
import { WHATS_NEW, type EntryId } from "@/lib/whats-new/entries";

const LATER_KEY = "otto-update-later";
const LOAD_TIMEOUT_MS = 10_000;

type NoticesValue = {
  /** Versão nova que existe, mesmo com o card fechado: é o que o menu usa. */
  update: Update | null;
  /** O único card que pode estar na tela agora. */
  card: Notice | null;
  /** A pessoa já clicou em Baixar para esta versão. */
  downloaded: boolean;
  /** A novidade que o card mostra. */
  news: (typeof WHATS_NEW)[number] | null;
  openInstall: (opener: HTMLElement | null) => void;
  download: (opener: HTMLElement | null) => void;
  closeUpdate: () => void;
  closeNews: () => void;
  openNewsDetails: () => void;
  openNewsMenu: (opener: HTMLElement | null) => void;
};

const NoticesContext = createContext<NoticesValue | null>(null);

export function useNotices(): NoticesValue | null {
  return useContext(NoticesContext);
}

const noSubscribe = () => () => {};

function storedLater(): Later | null {
  try {
    return readLater(window.localStorage.getItem(LATER_KEY));
  } catch {
    return null;
  }
}

/** A versão publicada, só no aplicativo que mostra o aviso. Falha ou resposta estranha não mudam nada. */
function useLatestRelease(enabled: boolean) {
  const [state, setState] = useState<{
    latest: LatestRelease | null;
    later: Later | null;
    at: number;
  } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    async function load() {
      let latest: LatestRelease | null = null;
      try {
        const response = await fetch("/desktop/latest", {
          cache: "no-store",
          signal: AbortSignal.timeout(LOAD_TIMEOUT_MS),
        });
        if (response.ok) latest = readLatest(await response.json());
      } catch {
        // Sem internet: fica quieto e tenta na próxima.
      }
      if (!alive) return;
      setState((current) => ({
        latest: latest ?? current?.latest ?? null,
        later: storedLater(),
        at: Date.now(),
      }));
    }
    const stop = watchRelease(() => void load(), document, window);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);
  return [state, setState] as const;
}

/**
 * Os dois avisos dentro do Otto ("versão nova" e "o que há de novo") e as janelas deles. Os cards ficam onde
 * são mostrados (barra lateral e Hoje); aqui mora o que decide qual aparece.
 */
export function NoticesProvider({
  pending,
  children,
}: {
  /** Novidade que esta conta ainda não viu, decidida no servidor. */
  pending: EntryId | null;
  children: ReactNode;
}) {
  const t = useTranslations("studio.appUpdate");
  const tn = useTranslations("studio.whatsNew");
  const userAgent = useSyncExternalStore(
    noSubscribe,
    () => navigator.userAgent,
    () => "",
  );
  const enabled = showsUpdates(userAgent);
  const [release, setRelease] = useLatestRelease(enabled);
  const update = release?.latest ? updateFor(userAgent, release.latest) : null;
  const [closed, setClosed] = useState<Notice | null>(null);
  const [downloadedVersion, setDownloadedVersion] = useState<string | null>(null);

  // "Primeiros passos" na tela nesta visita: as novidades ficam para a próxima.
  const { prefs } = useOnboarding();
  const stepsNow = prefs.onboardedAt !== null && prefs.checklistDismissedAt === null;
  const [stepsPending, setStepsPending] = useState(stepsNow);
  if (stepsNow && !stepsPending) setStepsPending(true);

  const news = WHATS_NEW.find((entry) => entry.id === pending) ?? null;
  const card = noticeToShow({
    update: update !== null && !isPutOff(release?.later ?? null, update.version, release?.at ?? 0),
    checking: enabled && release === null,
    news: news !== null,
    stepsPending,
    closed,
  });

  const opener = useRef<HTMLElement | null>(null);
  const [installOpen, setInstallOpen] = useState(false);
  /** Novidades na janela: uma (pelo card) ou todas (pelo menu). */
  const [reading, setReading] = useState<{ all: boolean; open: boolean }>({
    all: false,
    open: false,
  });

  function openInstall(from: HTMLElement | null) {
    opener.current = from;
    setInstallOpen(true);
  }

  const version = update?.version ?? null;
  function download(from: HTMLElement | null) {
    // Depois do clique: o link precisa continuar na tela até o navegador abrir o arquivo.
    window.setTimeout(() => {
      setDownloadedVersion(version);
      openInstall(from);
    });
  }

  function closeUpdate() {
    if (!version) return;
    const later = { version, at: Date.now() };
    try {
      window.localStorage.setItem(LATER_KEY, JSON.stringify(later));
    } catch {
      // Sem armazenamento, fica fechado só nesta visita.
    }
    setRelease((current) => (current ? { ...current, later, at: later.at } : current));
    setClosed("update");
    requestAnimationFrame(() => {
      if (!focusVisible('aside a[data-nav="/connect"]')) focusScreenTitle();
    });
  }

  /** Marca como vista. Se gravar falhar, o card volta na próxima visita. */
  function seen() {
    setClosed("whatsNew");
    if (pending) void markWhatsNewSeen(pending).catch(() => {});
  }

  function closeNews() {
    seen();
    // O cabeçalho só existe sem barra lateral.
    const phone = (document.querySelector(".app-header")?.getClientRects().length ?? 0) > 0;
    toast(tn(phone ? "laterPhone" : "laterDesktop"));
    requestAnimationFrame(() => {
      if (!focusVisible("#today-overdue", "#today-now", "#today-clear")) focusScreenTitle();
    });
  }

  function openNewsDetails() {
    // O card some junto: na volta o foco vai para o título da tela.
    opener.current = null;
    setReading({ all: false, open: true });
    seen();
  }

  function openNewsMenu(from: HTMLElement | null) {
    opener.current = from;
    setReading({ all: true, open: true });
  }

  const value: NoticesValue = {
    update,
    card,
    downloaded: version !== null && downloadedVersion === version,
    news,
    openInstall,
    download,
    closeUpdate,
    closeNews,
    openNewsDetails,
    openNewsMenu,
  };

  // Pela leitura do card: uma novidade só. A lista é guardada porque `pending` some depois de vista.
  const [detailId] = useState(pending);

  return (
    <NoticesContext.Provider value={value}>
      {children}
      {/* Fica sempre na página: o leitor de tela anuncia a versão nova uma vez, sem mover o foco. */}
      <div role="status" className="sr-only">
        {card === "update" ? t("title") : ""}
      </div>
      <InstallDialog
        open={installOpen}
        onOpenChange={setInstallOpen}
        opener={opener}
        update={update}
        downloaded={value.downloaded}
        onDownload={() => window.setTimeout(() => setDownloadedVersion(version))}
      />
      <WhatsNewDialog
        open={reading.open}
        onOpenChange={(open) => setReading((current) => ({ ...current, open }))}
        opener={opener}
        entries={
          reading.all
            ? [...WHATS_NEW].reverse()
            : WHATS_NEW.filter((entry) => entry.id === detailId)
        }
      />
    </NoticesContext.Provider>
  );
}

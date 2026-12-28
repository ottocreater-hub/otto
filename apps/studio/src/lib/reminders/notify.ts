/**
 * Onde o lembrete consegue aparecer neste aparelho e o aviso do sistema (`new Notification`). O cartaz dentro do Otto
 * fica em `components/studio/reminders-host.tsx` e existe sempre, com ou sem o aviso do sistema.
 */
import { desktopVersion } from "@/lib/auth/desktop";

/** Primeira versão do aplicativo que deixa a página mostrar avisos. */
export const REMINDER_APP_VERSION = "0.3.0";
/** Espera por um erro do aviso de teste antes de dá-lo como enviado. */
const TEST_ERROR_WAIT_MS = 1500;

export type Device = {
  /** Celular ou tablet: a página para quando sai da tela. */
  mobile: boolean;
  /** Versão do aplicativo de computador, ou `null` no navegador. */
  appVersion: string | null;
  mac: boolean;
};

export function deviceOf(userAgent: string, maxTouchPoints: number): Device {
  const mac = /Macintosh/.test(userAgent);
  // O iPad se apresenta como Mac; a tela de toque o separa.
  const mobile = /Android|iPhone|iPad|iPod|Mobile/.test(userAgent) || (mac && maxTouchPoints > 1);
  return { mobile, appVersion: desktopVersion(userAgent), mac: mac && !mobile };
}

export function isOlderVersion(version: string, than: string): boolean {
  const a = version.split(".").map(Number);
  const b = than.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}

const oldApp = (device: Device) =>
  device.appVersion !== null && isOlderVersion(device.appVersion, REMINDER_APP_VERSION);

/** `null`: o navegador não tem avisos (iPhone no Safari, por exemplo). */
export type Permission = NotificationPermission | null;

/**
 * O que o diálogo precisa separar: navegador com permissão (`system`), aplicativo 0.3.0 no Windows (`desktopWin`) e no
 * Mac (`desktopMac`), aplicativo anterior (`oldApp`), celular, e no navegador a espera ou o bloqueio. O botão de teste
 * vale em `system`, `desktopWin` e `desktopMac`.
 */
export type ReminderState =
  | "off"
  | "asking"
  | "system"
  | "desktopWin"
  | "desktopMac"
  | "blocked"
  | "oldApp"
  | "insideOnly"
  | "mobile";

export function reminderState(
  device: Device,
  { on, asking, permission }: { on: boolean; asking: boolean; permission: Permission },
): ReminderState {
  if (device.mobile) return "mobile";
  if (!on) return "off";
  if (oldApp(device)) return "oldApp";
  // No app do Mac a permissão sempre responde "granted", antes mesmo de o sistema perguntar: não dá para afirmar nada.
  if (device.appVersion !== null && device.mac) return "desktopMac";
  if (asking) return "asking";
  if (permission === "denied") return "blocked";
  if (permission !== "granted") return "insideOnly";
  return device.appVersion === null ? "system" : "desktopWin";
}

/** Só quando o clique que liga (ou o de testar) pode abrir o pedido do navegador. */
export function shouldAsk(device: Device, permission: Permission): boolean {
  return !device.mobile && !oldApp(device) && permission === "default";
}

export function canNotify(device: Device, permission: Permission): boolean {
  return !device.mobile && !oldApp(device) && permission === "granted";
}

type NotificationApi = new (title: string, options: NotificationOptions) => Notification;

export type SystemNotice = {
  title: string;
  body: string;
  tag: string;
  onClick: () => void;
};

/** `null` quando o navegador recusa criar o aviso (Chrome no Android, por exemplo). */
export function showSystemNotification(
  api: NotificationApi,
  { title, body, tag, onClick }: SystemNotice,
): Notification | null {
  try {
    const notice = new api(title, { body, tag });
    notice.onclick = () => {
      // No aplicativo, traz a janela mesmo minimizada.
      window.focus();
      onClick();
      notice.close();
    };
    return notice;
  } catch {
    return null;
  }
}

/** "sent" quer dizer enviado ao sistema; a página não tem como saber se apareceu. */
export function sendTestNotification(
  api: NotificationApi,
  content: { title: string; body: string },
): Promise<"sent" | "failed"> {
  const notice = showSystemNotification(api, {
    ...content,
    tag: "otto.reminders.test",
    onClick: () => {},
  });
  if (!notice) return Promise.resolve("failed");
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve("sent"), TEST_ERROR_WAIT_MS);
    notice.onerror = () => {
      clearTimeout(timer);
      resolve("failed");
    };
  });
}

/**
 * Põe o lembrete no título da janela e devolve quem desfaz. O Next troca o título ao mudar de tela: `watch` avisa e o
 * lembrete volta, guardando o título novo para devolver depois.
 */
export function holdTitle(
  doc: { title: string },
  label: string,
  watch: (changed: () => void) => () => void,
): () => void {
  const wanted = `${label} · Otto`;
  let original = doc.title;
  const apply = () => {
    if (doc.title === wanted) return;
    original = doc.title;
    doc.title = wanted;
  };
  apply();
  const stop = watch(apply);
  return () => {
    stop();
    if (doc.title === wanted) doc.title = original;
  };
}

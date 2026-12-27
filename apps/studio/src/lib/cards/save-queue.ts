/**
 * Fila de gravação dos cartões: uma gravação por vez em cada cartão. Vive fora da ficha, para o texto que não
 * salvou sobreviver ao fechar e ao trocar de cartão. Fica só na memória da página (nada no aparelho).
 *
 * Se outro lugar (outra aba, o Claude) mudou um campo que ainda não salvou, o campo fica **parado**: nada é gravado
 * por cima até a pessoa escolher entre a versão de fora (`takeTheirs`) e a dela (`keepMine`).
 *
 * Dois tipos de valor:
 * - **texto da ficha** (`retry`): se a gravação falha, continua na fila até salvar;
 * - **ação pontual** (mover no quadro, "Hoje", modo gravação): se falha, é descartada e quem pediu avisa.
 */
import type { CardFields } from "./model";

type Key = keyof CardFields;
type Patch = Partial<CardFields>;

export const RETRY_MS = 5000;
/** Sessão que não responde vira falha: a fila não fica presa. */
export const SESSION_TIMEOUT_MS = 30_000;

export type CardSave = {
  /** `null`: nada a mostrar. */
  status: "saving" | "saved" | "error" | null;
  /** Falhou ou espera a pessoa escolher. Continua assim enquanto a fila tenta de novo. */
  stuck: boolean;
  /** O que ainda não salvou: vale por cima do que veio do servidor. */
  unsaved: Patch;
  /** Campos parados: o que outro lugar pôs no banco antes de o texto da pessoa salvar. */
  theirs: Patch;
};

export type SaveIO<Row> = {
  /** Quem está na sessão agora. `null`: sem sessão (guarda e tenta depois). Lança se não deu para saber. */
  user: () => Promise<string | null>;
  /** `null`: o cartão não existe mais. Lança se não deu para ler. */
  read: (id: string) => Promise<Row | null>;
  /** Lança se não gravou. */
  write: (id: string, patch: Patch) => Promise<Row>;
};

export type SaveEvent<Row> =
  { type: "change" } | { type: "row"; row: Row } | { type: "gone"; id: string };

type Waiter<Row> = {
  keys: Key[];
  resolve: (ok: boolean) => void;
  onSaved?: (row: Row) => void;
};

type Entry<Row> = {
  waiting: Patch;
  sending: Patch;
  /** Campos cujo valor na fila é de uma ação pontual. */
  once: Set<Key>;
  /** Há valor na fila que ainda não foi tentado. */
  fresh: boolean;
  /** O que o servidor tinha quando a pessoa começou a mexer no campo. */
  base: Patch;
  /** Valores que já pedimos para gravar: se a resposta se perdeu, não é mudança de outra pessoa. */
  tried: Map<Key, Set<unknown>>;
  theirs: Patch;
  failed: boolean;
  saved: boolean;
  held: boolean;
  running: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  /** Quem espera o resultado da próxima tentativa. */
  waiters: Waiter<Row>[];
  /** Quem espera o resultado da tentativa em andamento. */
  attempt: Waiter<Row>[];
  /** Quem quer saber quando o valor finalmente salvar (o aviso de "publicado"). */
  later: Waiter<Row>[];
};

const keysOf = (patch: Patch) => Object.keys(patch) as Key[];
const has = (patch: Patch, key: Key) => Object.prototype.hasOwnProperty.call(patch, key);
const copy = (from: object, to: object, key: Key) => {
  (to as Record<string, unknown>)[key] = (from as Record<string, unknown>)[key];
};

function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("sem resposta")), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export function createSaveQueue<Row extends CardFields & { id: string }>(io: SaveIO<Row>) {
  const entries = new Map<string, Entry<Row>>();
  /** Último estado conhecido de cada cartão no servidor. */
  const seen = new Map<string, Row>();
  const deleted = new Set<string>();
  const listeners = new Set<(event: SaveEvent<Row>) => void>();
  let owner: string | null = null;
  /** Na aba que está saindo da conta, nada mais entra nem é enviado. */
  let closed = false;
  /** Muda a cada gravação que começa ou termina: uma leitura que atravessou uma delas está velha. */
  let epoch = 0;

  function emit(event: SaveEvent<Row> = { type: "change" }) {
    for (const listener of listeners) listener(event);
  }

  function entryOf(id: string): Entry<Row> {
    let entry = entries.get(id);
    if (!entry) {
      entry = {
        waiting: {},
        sending: {},
        once: new Set(),
        fresh: false,
        base: {},
        tried: new Map(),
        theirs: {},
        failed: false,
        saved: false,
        held: false,
        running: false,
        timer: null,
        waiters: [],
        attempt: [],
        later: [],
      };
      entries.set(id, entry);
    }
    return entry;
  }

  const stopTimer = (entry: Entry<Row>) => {
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.timer = null;
  };

  /** Campos da fila que podem ir agora (os parados esperam a pessoa escolher). */
  const sendable = (entry: Entry<Row>) =>
    keysOf(entry.waiting).filter((key) => !has(entry.theirs, key));

  function forget(entry: Entry<Row>, key: Key) {
    delete entry.base[key];
    entry.tried.delete(key);
    entry.once.delete(key);
  }

  /** Falhou ou está parado: olha de novo daqui a pouco. */
  function schedule(id: string, entry: Entry<Row>) {
    if (entry.timer !== null || entry.held || keysOf(entry.waiting).length === 0) return;
    if (!entry.failed && keysOf(entry.theirs).length === 0) return;
    entry.timer = setTimeout(() => {
      entry.timer = null;
      void (sendable(entry).length > 0 ? run(id) : verify(id));
    }, RETRY_MS);
  }

  /** Quem está na sessão. `false`: outra conta entrou, e a fila da anterior já foi jogada fora. */
  async function sameAccount(): Promise<boolean> {
    const user = await within(io.user(), SESSION_TIMEOUT_MS);
    if (user === null) throw new Error("sem sessão");
    owner ??= user;
    if (user === owner) return true;
    clear();
    owner = user;
    return false;
  }

  /** Relê o cartão antes de insistir: ele pode ter sido apagado ou mudado. `false`: não há mais o que fazer. */
  async function reread(id: string, stale: () => boolean): Promise<boolean> {
    const row = await io.read(id);
    if (stale()) return false;
    if (!row) {
      discard(id);
      seen.delete(id);
      emit({ type: "gone", id });
      return false;
    }
    look(row);
    emit({ type: "row", row });
    return true;
  }

  /** Tudo parado: só confere se o cartão ainda existe e qual é a versão de fora mais nova. */
  async function verify(id: string) {
    const entry = entries.get(id);
    if (!entry || entry.running) return;
    const stale = () => closed || entries.get(id) !== entry;
    entry.running = true;
    try {
      if ((await sameAccount()) && !stale()) await reread(id, stale);
    } catch {
      /* sem rede: tenta depois */
    }
    entry.running = false;
    if (stale()) return;
    emit();
    if (sendable(entry).length > 0) void run(id);
    else schedule(id, entry);
  }

  function discard(id: string) {
    const entry = entries.get(id);
    if (!entry) return;
    stopTimer(entry);
    entries.delete(id);
    for (const waiter of [...entry.waiters, ...entry.attempt]) waiter.resolve(false);
  }

  /** O servidor mostrou este cartão: algum campo ainda não salvo mudou por outro lado? */
  function look(row: Row) {
    seen.set(row.id, row);
    const entry = entries.get(row.id);
    if (!entry) return false;
    let changed = false;
    for (const key of keysOf({ ...entry.sending, ...entry.waiting })) {
      // Ação pontual é uma escolha de agora: não para.
      if (entry.once.has(key) || !has(entry.base, key)) continue;
      const mine = has(entry.waiting, key) ? entry.waiting[key] : entry.sending[key];
      if (Object.is(row[key], mine)) {
        if (!has(entry.theirs, key)) continue;
        delete entry.theirs[key];
      } else if (Object.is(row[key], entry.base[key]) || entry.tried.get(key)?.has(row[key])) {
        continue;
      } else copy(row, entry.theirs, key);
      copy(row, entry.base, key);
      changed = true;
    }
    return changed;
  }

  async function run(id: string) {
    const entry = entries.get(id);
    if (!entry || entry.running) return;
    stopTimer(entry);
    entry.running = true;
    /** Saiu da conta, apagou o cartão etc. enquanto esperava a rede. */
    const stale = () => closed || entries.get(id) !== entry;
    const fail = (waiters: Waiter<Row>[]) => waiters.forEach((w) => w.resolve(false));

    while (!entry.held && sendable(entry).length > 0) {
      const waiters = entry.waiters;
      entry.waiters = [];
      entry.attempt = waiters;
      entry.fresh = false;
      // Os campos parados continuam na fila; o resto vai.
      let patch: Patch = {};
      for (const key of sendable(entry)) {
        copy(entry.waiting, patch, key);
        delete entry.waiting[key];
      }
      entry.sending = patch;
      epoch += 1;
      emit();

      let row: Row | null = null;
      try {
        const mine = await sameAccount();
        if (!mine || stale()) return fail(waiters);
        if (entry.failed) {
          if (!(await reread(id, stale))) return fail(waiters);
          // O que mudou por fora durante a falha não é gravado: volta para a fila e espera a escolha.
          const free: Patch = {};
          for (const key of keysOf(patch)) {
            if (!has(entry.theirs, key)) copy(patch, free, key);
            else if (!has(entry.waiting, key)) copy(patch, entry.waiting, key);
          }
          patch = entry.sending = free;
        }
        if (keysOf(patch).length > 0) {
          for (const key of keysOf(patch)) {
            const values = entry.tried.get(key) ?? new Set<unknown>();
            entry.tried.set(key, values.add(patch[key]));
          }
          row = await io.write(id, patch);
        }
      } catch {
        row = null;
      }
      epoch += 1;
      if (stale()) return fail(waiters);
      entry.sending = {};

      if (row) {
        entry.failed = false;
        entry.saved = true;
        seen.set(id, row);
        for (const key of keysOf(patch)) {
          if (has(entry.waiting, key)) copy(row, entry.base, key);
          else forget(entry, key);
        }
        emit({ type: "row", row });
        const pending = (w: Waiter<Row>) => w.keys.some((k) => has(entry.theirs, k));
        for (const waiter of waiters) waiter.resolve(!pending(waiter));
        const done = entry.later.filter((w) => w.keys.every((k) => !has(entry.waiting, k)));
        entry.later = entry.later.filter((w) => !done.includes(w));
        for (const waiter of [...waiters.filter((w) => !pending(w)), ...done])
          waiter.onSaved?.(row);
        continue;
      }

      // Não salvou. O que a pessoa escreveu depois vale mais; ação pontual não se repete.
      for (const key of keysOf(patch)) {
        if (has(entry.waiting, key)) continue;
        if (entry.once.has(key)) forget(entry, key);
        else copy(patch, entry.waiting, key);
      }
      // Sem nada para gravar (tudo parado) não é falha de rede.
      entry.failed = keysOf(patch).length > 0 && keysOf(entry.waiting).length > 0;
      for (const waiter of waiters) {
        waiter.resolve(false);
        if (waiter.onSaved && waiter.keys.every((k) => has(entry.waiting, k)))
          entry.later.push(waiter);
      }
      // Chegou coisa nova durante a tentativa: vai agora. Senão, espera para repetir.
      if (!entry.fresh) break;
    }

    // Quem chegou pedindo um campo parado não vai ter resposta até a escolha.
    if (!entry.held && sendable(entry).length === 0) {
      fail(entry.waiters);
      entry.waiters = [];
    }
    entry.running = false;
    if (!stale()) {
      schedule(id, entry);
      emit();
    }
  }

  function push(
    id: string,
    patch: Patch,
    { retry, onSaved }: { retry: boolean; onSaved?: (row: Row) => void },
  ): Promise<boolean> {
    const keys = keysOf(patch);
    if (closed || deleted.has(id) || keys.length === 0) return Promise.resolve(false);
    const entry = entryOf(id);
    const server = seen.get(id);
    for (const key of keys) {
      if (server && !has(entry.base, key)) copy(server, entry.base, key);
      copy(patch, entry.waiting, key);
      if (retry) entry.once.delete(key);
      else entry.once.add(key);
    }
    entry.fresh = true;
    const result = new Promise<boolean>((resolve) =>
      entry.waiters.push({ keys, resolve, onSaved }),
    );
    emit();
    void run(id);
    return result;
  }

  /** Espera o que falta salvar (e tenta já). `true` quando não sobra nada. */
  function flush(id: string): Promise<boolean> {
    const entry = entries.get(id);
    if (!entry) return Promise.resolve(true);
    const keys = keysOf(entry.waiting);
    if (keys.length === 0) {
      if (keysOf(entry.sending).length === 0) return Promise.resolve(true);
      return new Promise((resolve) => entry.attempt.push({ keys: [], resolve }));
    }
    if (entry.held || sendable(entry).length === 0) return Promise.resolve(false);
    const result = new Promise<boolean>((resolve) => entry.waiters.push({ keys, resolve }));
    void run(id);
    return result;
  }

  /** Joga a fila fora. O dono fica: se entrar outra conta, ela não herda nada. */
  function clear() {
    for (const id of [...entries.keys()]) discard(id);
    seen.clear();
    deleted.clear();
    epoch += 1;
    emit();
  }

  function hasUnsaved(): boolean {
    for (const entry of entries.values())
      if (keysOf(entry.waiting).length + keysOf(entry.sending).length > 0) return true;
    return false;
  }

  return {
    push,
    flush,
    /** Tenta já tudo o que falta. `true` quando não sobra nada. */
    async flushAll(): Promise<boolean> {
      await Promise.all([...entries.keys()].map(flush));
      return !hasUnsaved();
    },
    clear,
    /** Esta aba está saindo da conta. */
    close() {
      closed = true;
      clear();
    },
    /** A sessão da página. Se for outra conta, a fila da anterior é jogada fora. */
    bind(userId: string) {
      if (owner !== null && owner !== userId) clear();
      owner = userId;
      closed = false;
    },
    /** Linhas lidas do servidor (só leituras que não atravessaram uma gravação). */
    observe(rows: Row[]) {
      let changed = false;
      for (const row of rows) changed = look(row) || changed;
      if (changed) emit();
    },
    /** "Ver versão nova": o texto parado é descartado e vale o que está no banco. Devolve essa versão. */
    takeTheirs(id: string): Patch {
      const entry = entries.get(id);
      if (!entry) return {};
      const theirs = entry.theirs;
      for (const key of keysOf(theirs)) {
        delete entry.waiting[key];
        forget(entry, key);
      }
      entry.theirs = {};
      if (keysOf(entry.waiting).length === 0) {
        entry.failed = false;
        stopTimer(entry);
      }
      const row = seen.get(id);
      if (row) emit({ type: "row", row });
      emit();
      return theirs;
    },
    /** "Manter o meu": a pessoa viu a versão de fora e escolheu a dela. */
    keepMine(id: string) {
      const entry = entries.get(id);
      if (!entry) return;
      for (const key of keysOf(entry.theirs)) copy(entry.theirs, entry.base, key);
      entry.theirs = {};
      stopTimer(entry);
      emit();
      void run(id);
    },
    /** Antes de apagar: não começa gravação nova deste cartão. */
    hold(id: string) {
      const entry = entries.get(id);
      if (!entry) return;
      entry.held = true;
      stopTimer(entry);
    },
    /** Não apagou: segue de onde estava. */
    release(id: string) {
      const entry = entries.get(id);
      if (!entry) return;
      entry.held = false;
      void run(id);
    },
    /** Apagou: o que estava na fila não tem mais onde ir. */
    drop(id: string) {
      deleted.add(id);
      discard(id);
      seen.delete(id);
      epoch += 1;
      emit();
    },
    /** A rede voltou. */
    retryAll() {
      for (const [id, entry] of entries) if (entry.failed) void run(id);
    },
    hasUnsaved,
    busy(): boolean {
      for (const entry of entries.values()) if (keysOf(entry.sending).length > 0) return true;
      return false;
    },
    epoch: () => epoch,
    snapshot(): ReadonlyMap<string, CardSave> {
      const out = new Map<string, CardSave>();
      for (const [id, entry] of entries) {
        const unsaved = { ...entry.sending, ...entry.waiting };
        const stuck = entry.failed || keysOf(entry.theirs).length > 0;
        const status = keysOf(entry.sending).length
          ? "saving"
          : stuck
            ? "error"
            : entry.saved
              ? "saved"
              : null;
        out.set(id, { status, stuck, unsaved, theirs: { ...entry.theirs } });
      }
      return out;
    },
    subscribe(listener: (event: SaveEvent<Row>) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type SaveQueue<Row extends CardFields & { id: string }> = ReturnType<
  typeof createSaveQueue<Row>
>;

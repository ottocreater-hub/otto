import { cacheLife } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  devGithubInfo,
  DOWNLOAD_FILES,
  downloadUrl,
  fetchRelease,
  fetchStars,
  getGithubInfo,
  getLatestRelease,
} from "./github";

// Imita o que o Next faz em `unstable_cache`: guarda o último resultado bom e o devolve quando a
// nova consulta falha. Aqui todo valor guardado já nasce vencido, para cada chamada consultar de novo.
const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  unstable_cache: (run: () => Promise<unknown>, keys: string[]) => async () => {
    try {
      const value = await run();
      store.set(keys.join(), value);
      return value;
    } catch (error) {
      if (store.has(keys.join())) return store.get(keys.join());
      throw error;
    }
  },
}));

const REPO = "https://api.github.com/repos/ottocreater-hub/otto";

function fakeFetch(answers: { repo: [number, unknown]; release: [number, unknown] }) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const [status, body] = String(input) === REPO ? answers.repo : answers.release;
    return new Response(JSON.stringify(body), { status });
  });
}

const asset = (name: string, state = "uploaded") => ({ name, state });

const published = { assets: Object.values(DOWNLOAD_FILES).map((name) => asset(name)) };
const ALL = ["macArm", "macIntel", "windows"];
const github = (repo: [number, unknown], release: [number, unknown]) =>
  vi.stubGlobal("fetch", fakeFetch({ repo, release }));

/** `fetch` que nunca responde: só desiste quando o limite de espera cancela. */
const silent = () =>
  vi.fn(
    (_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }),
  );

// A pausa depois de uma falha fica na memória do módulo: cada teste começa bem depois do anterior.
let clock = Date.parse("2030-01-01T00:00:00Z");
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime((clock += 3_600_000));
});

afterEach(() => {
  vi.useRealTimers();
  store.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("consulta ao GitHub", () => {
  it("repositório sem estrelas e sem versão (o estado de hoje)", async () => {
    github([200, { stargazers_count: 0 }], [404, { message: "Not Found" }]);
    expect(await fetchStars()).toBeNull();
    expect(await fetchRelease()).toEqual({ version: null, files: [] });
  });

  it("com estrelas e os três arquivos", async () => {
    github([200, { stargazers_count: 1234 }], [200, published]);
    expect(await getGithubInfo()).toEqual({ stars: 1234, files: ALL });
  });

  it("só oferece o que existe e terminou de subir", async () => {
    github(
      [200, { stargazers_count: 2 }],
      [
        200,
        {
          assets: [
            asset(DOWNLOAD_FILES.macArm),
            asset(DOWNLOAD_FILES.windows, "starter"),
            asset("Otto-mac-x64.dmg.blockmap"),
          ],
        },
      ],
    );
    expect((await fetchRelease()).files).toEqual(["macArm"]);
  });

  it("GitHub limitando ou com erro é falha, não resposta vazia", async () => {
    github([403, {}], [500, {}]);
    await expect(fetchStars()).rejects.toThrow("403");
    await expect(fetchRelease()).rejects.toThrow("500");
  });

  it("corpo estranho não quebra", async () => {
    github([200, null], [200, { assets: "x" }]);
    expect(await getGithubInfo()).toEqual({ stars: null, files: [] });
  });

  it("GitHub que não responde é abandonado no limite de espera", async () => {
    const started = Date.now();
    await expect(fetchStars(silent(), 50)).rejects.toThrow();
    await expect(fetchRelease(silent(), 50)).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe("último resultado bom", () => {
  it("falha depois de um resultado bom mantém o número e os botões", async () => {
    github([200, { stargazers_count: 7 }], [200, published]);
    await getGithubInfo();
    github([500, {}], [403, {}]);
    expect(await getGithubInfo()).toEqual({ stars: 7, files: ALL });
    expect(cacheLife).toHaveBeenLastCalledWith(expect.objectContaining({ revalidate: 3600 }));
  });

  it("falha só da consulta da versão mantém os botões e atualiza o número", async () => {
    github([200, { stargazers_count: 7 }], [200, published]);
    await getGithubInfo();
    github([200, { stargazers_count: 8 }], [500, {}]);
    expect(await getGithubInfo()).toEqual({ stars: 8, files: ALL });
  });

  it("falha só da versão sem resultado anterior ainda mostra o número", async () => {
    github([200, { stargazers_count: 8 }], [500, {}]);
    expect(await getGithubInfo()).toEqual({ stars: 8, files: [] });
    expect(cacheLife).toHaveBeenLastCalledWith(expect.objectContaining({ revalidate: 300 }));
  });

  it("build com o GitHub fora do ar não quebra nem trava", async () => {
    vi.stubGlobal("fetch", silent());
    const started = Date.now();
    expect(await getGithubInfo()).toEqual({ stars: null, files: [] });
    // As duas consultas correm juntas, cada uma com limite de 2,5 s.
    expect(Date.now() - started).toBeLessThan(4000);
    expect(cacheLife).toHaveBeenLastCalledWith(expect.objectContaining({ revalidate: 300 }));
  });
});

describe("variáveis de desenvolvimento", () => {
  const vars = { OTTO_DEV_GITHUB_STARS: "128", OTTO_DEV_GITHUB_RELEASE: "1" };

  it("simulam estrelas e versão no next dev", () => {
    expect(devGithubInfo({ NODE_ENV: "development", ...vars })).toEqual({
      stars: 128,
      files: ["macArm", "macIntel", "windows"],
    });
  });

  it.each(["production", "test", undefined])("não valem com NODE_ENV=%s", (NODE_ENV) => {
    expect(devGithubInfo({ NODE_ENV, ...vars })).toBeNull();
  });

  it("sem elas, o next dev pergunta ao GitHub", () => {
    expect(devGithubInfo({ NODE_ENV: "development" })).toBeNull();
  });

  it("em produção a página usa a resposta do GitHub, mesmo com as variáveis", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("OTTO_DEV_GITHUB_STARS", "128");
    vi.stubEnv("OTTO_DEV_GITHUB_RELEASE", "1");
    vi.stubGlobal("fetch", fakeFetch({ repo: [200, {}], release: [404, {}] }));
    expect(await getGithubInfo()).toEqual({ stars: null, files: [] });
  });
});

describe("última versão publicada (/desktop/latest)", () => {
  const tagged = { tag_name: "app-v0.5.0", ...published };

  it("versão e arquivos da mesma publicação", async () => {
    github([200, {}], [200, tagged]);
    expect(await getLatestRelease()).toEqual({ version: "0.5.0", files: ALL });
  });

  it("marca estranha, nada publicado ou GitHub fora do ar: nada, sem erro", async () => {
    github([200, {}], [200, { ...tagged, tag_name: "v0.5.0" }]);
    expect(await getLatestRelease()).toEqual({ version: null, files: [] });
    store.clear();
    github([200, {}], [404, {}]);
    expect(await getLatestRelease()).toEqual({ version: null, files: [] });
    store.clear();
    github([200, {}], [500, {}]);
    expect(await getLatestRelease()).toEqual({ version: null, files: [] });
  });

  it("falha depois de um resultado bom mantém a versão", async () => {
    github([200, {}], [200, tagged]);
    await getLatestRelease();
    github([200, {}], [403, {}]);
    expect(await getLatestRelease()).toEqual({ version: "0.5.0", files: ALL });
  });

  it("GitHub fora do ar: vários pedidos fazem uma pergunta por minuto, e o aviso volta com ele", async () => {
    const down = fakeFetch({ repo: [200, {}], release: [500, {}] });
    vi.stubGlobal("fetch", down);
    const answers = await Promise.all([getLatestRelease(), getLatestRelease()]);
    answers.push(await getLatestRelease(), await getLatestRelease());
    expect(answers).toEqual(Array(4).fill({ version: null, files: [] }));
    expect(down).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 59_000);
    await getLatestRelease();
    expect(down).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 2_000);
    await getLatestRelease();
    await getLatestRelease();
    expect(down).toHaveBeenCalledTimes(2);

    github([200, {}], [200, tagged]);
    vi.setSystemTime(Date.now() + 61_000);
    expect(await getLatestRelease()).toEqual({ version: "0.5.0", files: ALL });
  });

  it("durante a pausa a última versão boa continua valendo", async () => {
    github([200, {}], [200, tagged]);
    await getLatestRelease();
    github([200, {}], [500, {}]);
    await getLatestRelease();
    expect(await getLatestRelease()).toEqual({ version: "0.5.0", files: ALL });
  });

  it("no next dev, a variável simula uma versão; em produção não vale", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("OTTO_DEV_GITHUB_RELEASE", "9.9.9");
    expect(await getLatestRelease()).toEqual({ version: "9.9.9", files: ALL });
    vi.stubEnv("NODE_ENV", "production");
    github([200, {}], [404, {}]);
    expect(await getLatestRelease()).toEqual({ version: null, files: [] });
  });
});

it("o link baixa direto da última versão", () => {
  expect(downloadUrl("windows")).toBe(
    "https://github.com/ottocreater-hub/otto/releases/latest/download/Otto-windows-x64.exe",
  );
});

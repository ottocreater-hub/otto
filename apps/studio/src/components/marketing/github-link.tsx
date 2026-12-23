import { getLocale, getTranslations } from "next-intl/server";
import { GithubIcon, StarIcon } from "@/components/icons";
import { getGithubInfo, REPO_URL } from "@/lib/landing/github";

/** GitHub e estrelas, ao lado da marca. Sem número (zero ou GitHub fora), ficam só os ícones. */
export async function GithubLink() {
  const [{ stars }, t, locale] = await Promise.all([
    getGithubInfo(),
    getTranslations("studio.download"),
    getLocale(),
  ]);
  const count =
    stars === null
      ? null
      : new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(
          stars,
        );
  return (
    <a
      href={REPO_URL}
      rel="noreferrer"
      aria-label={stars === null ? t("github") : t("githubStars", { count: stars })}
      className="inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-full px-1 text-sm sm:px-2 font-medium text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid md:h-9 md:min-w-9"
    >
      <GithubIcon className="size-5" />
      {/* Sem lugar (celular muito estreito e tablet em pé), fica só o logo: o cabeçalho não rola de lado. */}
      <span className="flex items-center gap-1 max-[359px]:hidden md:max-[839px]:hidden">
        <StarIcon className="size-4" />
        {count === null ? null : <span className="tabular-nums">{count}</span>}
      </span>
    </a>
  );
}

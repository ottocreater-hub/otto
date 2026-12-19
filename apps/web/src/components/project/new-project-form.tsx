"use client";

import { ArrowRight, CircleAlert, Info, Link2, Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AuthorizationLearnMore } from "@/components/project/authorization-learn-more";
import { HttpWarning } from "@/components/scan/http-warning";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { apiRequest } from "@/lib/client/api";
import { AUTHORIZATION_VERSION, type AuthorizationEnglish } from "@/lib/ui/authorization-v1";
import { apiErrorKey } from "@/lib/ui/labels";
import { normalizeUrlInput, suggestProjectName } from "@/lib/ui/url";

type Errors = { url?: string; name?: string; authorized?: string };
type Banner = { kind: "error" | "info"; text: string } | null;

export function NewProjectForm({
  initialUrl,
  authorizationEnglish,
}: {
  initialUrl?: string;
  /** Texto de autorização em inglês, só nas páginas em es e pt-BR (link "Ver em inglês"). */
  authorizationEnglish: AuthorizationEnglish | null;
}) {
  const t = useTranslations("newProject");
  const tAuth = useTranslations("authorization");
  const tError = useTranslations("errors.api");
  const locale = useLocale();
  const router = useRouter();
  const startUrl = initialUrl ? normalizeUrlInput(initialUrl) : "";
  const [url, setUrl] = useState(startUrl);
  const [name, setName] = useState(startUrl ? suggestProjectName(startUrl) : "");
  const [nameEdited, setNameEdited] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<Banner>(null);
  const [pending, setPending] = useState(false);

  const urlRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const authRef = useRef<HTMLButtonElement>(null);

  // Foco inicial: no checkbox quando chegou com ?url=, senão no campo de URL.
  useEffect(() => {
    (startUrl ? authRef.current : urlRef.current)?.focus();
  }, [startUrl]);

  const isHttp = url.trim().toLowerCase().startsWith("http://");

  function onUrlChange(value: string) {
    setUrl(value);
    setErrors((e) => ({ ...e, url: undefined }));
    if (!nameEdited) setName(suggestProjectName(normalizeUrlInput(value)));
  }

  function onUrlBlur() {
    const normalized = normalizeUrlInput(url);
    if (normalized !== url) setUrl(normalized);
    if (!nameEdited) setName(suggestProjectName(normalized));
  }

  function focusFirst(next: Errors) {
    if (next.url) urlRef.current?.focus();
    else if (next.name) nameRef.current?.focus();
    else if (next.authorized) authRef.current?.focus();
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setBanner(null);

    const cleanUrl = normalizeUrlInput(url);
    const cleanName = name.trim();
    const next: Errors = {};
    if (!cleanUrl) next.url = t("errors.urlRequired");
    if (!cleanName) next.name = t("errors.nameRequired");
    if (!authorized) next.authorized = tAuth("error");
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirst(next);
      return;
    }

    setPending(true);
    const created = await apiRequest<{ project: { id: string } }>("/api/projects", {
      method: "POST",
      body: {
        name: cleanName,
        url: cleanUrl,
        authorization: true,
        // Idioma em que a pessoa leu o texto de autorização (a versão continua v1).
        authorization_locale: locale,
      },
    });

    if (!created.ok) {
      setPending(false);
      if (created.code === "unauthenticated") {
        router.replace("/login?next=/projects/new");
        return;
      }
      const fieldErrors: Errors = {};
      if (created.code === "invalid_url" || created.code === "target_blocked") {
        fieldErrors.url = tError(apiErrorKey(created.code));
      } else if (created.code === "authorization_required") {
        fieldErrors.authorized = tAuth("error");
      } else if (created.code === "rate_limited") {
        const wait = created.retryAfterSeconds;
        setBanner({
          kind: "info",
          text: wait ? t("errors.rateLimitedWait", { seconds: wait }) : t("errors.rateLimited"),
        });
      } else {
        setBanner({ kind: "error", text: tError("internal_error") });
      }
      setErrors(fieldErrors);
      focusFirst(fieldErrors);
      return;
    }

    const projectId = created.data.project.id;
    const scan = await apiRequest<{ scan_id: string }>("/api/scans", {
      method: "POST",
      body: { project_id: projectId },
    });
    // O projeto já existe: nunca deixe o usuário no formulário (criaria um duplicado).
    if (scan.ok) router.push(`/scans/${scan.data.scan_id}`);
    else router.push(`/projects/${projectId}?error=${scan.code}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="authorization_statement_version" value={AUTHORIZATION_VERSION} />

      {banner ? (
        <Alert variant={banner.kind === "error" ? "destructive" : "default"}>
          {banner.kind === "error" ? (
            <CircleAlert aria-hidden="true" />
          ) : (
            <Info aria-hidden="true" />
          )}
          <AlertDescription>{banner.text}</AlertDescription>
        </Alert>
      ) : null}

      <FieldGroup className="gap-6">
        <Field data-invalid={errors.url ? true : undefined}>
          <FieldLabel htmlFor="url">{t("url.label")}</FieldLabel>
          <InputGroup className="h-10">
            <InputGroupAddon>
              <Link2 aria-hidden="true" className="size-4" />
            </InputGroupAddon>
            <InputGroupInput
              ref={urlRef}
              id="url"
              name="url"
              type="url"
              inputMode="url"
              autoComplete="url"
              maxLength={2048}
              required
              placeholder={t("url.placeholder")}
              className="font-mono text-sm"
              value={url}
              disabled={pending}
              onChange={(e) => onUrlChange(e.target.value)}
              onBlur={onUrlBlur}
              aria-invalid={errors.url ? true : undefined}
              aria-describedby={errors.url ? "url-error" : "url-hint"}
            />
          </InputGroup>
          {errors.url ? (
            <FieldError id="url-error">{errors.url}</FieldError>
          ) : (
            <FieldDescription id="url-hint">{t("url.hint")}</FieldDescription>
          )}
          {isHttp ? <HttpWarning /> : null}
        </Field>

        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor="name">{t("name.label")}</FieldLabel>
          <Input
            ref={nameRef}
            id="name"
            name="name"
            required
            maxLength={100}
            value={name}
            disabled={pending}
            onChange={(e) => {
              setName(e.target.value);
              setNameEdited(true);
              setErrors((x) => ({ ...x, name: undefined }));
            }}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? "name-error" : "name-hint"}
          />
          {errors.name ? (
            <FieldError id="name-error">{errors.name}</FieldError>
          ) : (
            <FieldDescription id="name-hint">{t("name.hint")}</FieldDescription>
          )}
        </Field>

        <div className="rounded-xl border p-4 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent/60">
          <Field orientation="horizontal" data-invalid={errors.authorized ? true : undefined}>
            <Checkbox
              ref={authRef}
              id="authorized"
              name="authorized"
              // Consentimento é um ato sobre o texto na tela: não entra no rascunho da troca de idioma.
              data-no-draft=""
              required
              checked={authorized}
              disabled={pending}
              onCheckedChange={(v) => {
                setAuthorized(v === true);
                setErrors((x) => ({ ...x, authorized: undefined }));
              }}
              aria-describedby="authorized-desc"
              aria-invalid={errors.authorized ? true : undefined}
            />
            <FieldContent>
              <FieldLabel htmlFor="authorized">
                <FieldTitle>{tAuth("label")}</FieldTitle>
              </FieldLabel>
              <FieldDescription id="authorized-desc">
                {tAuth("description")} <AuthorizationLearnMore english={authorizationEnglish} />
              </FieldDescription>
              {errors.authorized ? <FieldError>{errors.authorized}</FieldError> : null}
            </FieldContent>
          </Field>
        </div>
      </FieldGroup>

      <div>
        <Separator className="my-2" />
        <p className="mt-4 flex gap-2 text-sm text-muted-foreground">
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t("lockNote")}
        </p>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="ghost" size="xl" className="max-sm:w-full">
          <Link href="/dashboard">{t("cancel")}</Link>
        </Button>
        <Button type="submit" size="xl" disabled={pending} className="max-sm:w-full">
          {pending ? (
            <>
              <Spinner data-icon="inline-start" role="presentation" />
              {t("starting")}
            </>
          ) : (
            <>
              {t("start")}
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** URLs e caminhos sempre em mono. Link externo abre em outra aba sem referrer. */
export function UrlText({
  url,
  href,
  truncate = false,
  className,
}: {
  url: string;
  /** Se informado, vira link externo. */
  href?: string;
  truncate?: boolean;
  className?: string;
}) {
  const classes = cn("font-mono text-[13px]", truncate ? "block truncate" : "break-all", className);
  if (!href) {
    return (
      <span className={classes} title={truncate ? url : undefined}>
        {url}
      </span>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={cn(classes, "inline-flex items-center gap-1 hover:underline")}
    >
      <span className={truncate ? "truncate" : undefined}>{url}</span>
      <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
    </a>
  );
}

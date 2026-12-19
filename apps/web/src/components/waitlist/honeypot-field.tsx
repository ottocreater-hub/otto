import { WAITLIST_HONEYPOT_FIELD } from "@/lib/waitlist/constants";

/** Isca anti-robô: fora da tela, fora da ordem de tab e fora da árvore de acessibilidade. */
export function HoneypotField() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -left-[9999px] size-px overflow-hidden"
    >
      <input
        type="text"
        name={WAITLIST_HONEYPOT_FIELD}
        defaultValue=""
        tabIndex={-1}
        autoComplete="off"
      />
    </div>
  );
}

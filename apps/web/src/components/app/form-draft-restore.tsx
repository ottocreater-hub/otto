"use client";

import { useEffect } from "react";
import {
  NO_DRAFT_ATTRIBUTE,
  readFields,
  saveDraft,
  takeDraft,
  type DraftField,
} from "@/i18n/form-draft";

/** Guarda os campos da tela atual (sem senha) antes de trocar de idioma. */
export function captureFormDraft(): void {
  try {
    saveDraft(window.sessionStorage, window.location.pathname, readFields(document));
  } catch {
    // sessionStorage bloqueado: segue sem rascunho.
  }
}

/** O React põe `__reactProps$…` no elemento ao hidratar; antes disso o evento não chega ao onChange. */
function isHydrated(el: Element): boolean {
  return Object.keys(el).some((key) => key.startsWith("__reactProps"));
}

function findField(key: string): Element | null {
  return document.getElementById(key) ?? document.querySelector(`[name="${key}"]`);
}

/** Escreve no campo pelo setter nativo e avisa o React (campos controlados e não controlados). */
function setField(el: Element, field: DraftField): void {
  // Segunda trava: mesmo que um rascunho antigo traga o campo, consentimento não se restaura.
  if (el.hasAttribute(NO_DRAFT_ATTRIBUTE)) return;
  if (field.checked !== undefined) {
    if (
      el.getAttribute("role") === "checkbox" &&
      (el.getAttribute("aria-checked") === "true") !== field.checked
    ) {
      (el as HTMLElement).click();
    }
    return;
  }
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
  if (el.type === "password" || el.value === field.value) return;
  const proto =
    el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, field.value ?? "");
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Devolve o que a pessoa digitou depois da troca de idioma. Não renderiza nada. Roda ao montar o
 * layout (que remonta a cada troca de idioma); sem rascunho não faz nada. Espera cada campo
 * hidratar (até 4 s) antes de escrever nele.
 */
export function FormDraftRestore() {
  useEffect(() => {
    let fields: DraftField[] = [];
    try {
      fields = takeDraft(window.sessionStorage, window.location.pathname);
    } catch {
      return;
    }
    if (fields.length === 0) return;
    let pending = fields;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      pending = pending.filter((field) => {
        const el = findField(field.key);
        if (!el || !isHydrated(el)) return true;
        setField(el, field);
        return false;
      });
      if (pending.length === 0 || tries >= 40) window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, []);
  return null;
}

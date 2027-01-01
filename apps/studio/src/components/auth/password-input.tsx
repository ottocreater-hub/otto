"use client";

import { EyeIcon, EyeOffIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";

/**
 * Campo de senha com botão de mostrar/esconder. O botão nunca envia o formulário.
 * O Next guarda as últimas telas escondidas, com o que foi digitado: ao sair da tela, a senha é apagada, para não
 * reaparecer a quem usar o navegador depois.
 */
export function PasswordInput(props: Omit<ComponentProps<"input">, "type" | "ref">) {
  const t = useTranslations("auth.fields");
  const [visible, setVisible] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const field = input.current;
    return () => {
      if (field) field.value = "";
      setVisible(false);
    };
  }, []);
  return (
    <InputGroup className="h-11 rounded-md">
      <InputGroupInput {...props} ref={input} type={visible ? "text" : "password"} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          type="button"
          size="icon-xs"
          className="max-md:w-11"
          aria-label={visible ? t("hidePassword") : t("showPassword")}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}

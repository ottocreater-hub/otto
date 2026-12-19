import { useTranslations } from "next-intl";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  type FieldErrorCode,
} from "@dino/shared/schemas";

/** Texto de um erro de campo, pelo código que a Server Action devolveu (`forms.fieldError.<código>`). */
export function useFieldErrorText(): (code: FieldErrorCode | undefined) => string | null {
  const t = useTranslations("forms.fieldError");
  return (code) => (code ? t(code, { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH }) : null);
}

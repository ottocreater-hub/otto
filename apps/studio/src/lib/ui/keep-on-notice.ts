/** Tocar no aviso fixo (sessão encerrada, texto sem salvar) não é tocar fora: a ficha ou o diálogo continua aberto. */
export function keepOnNotice<E extends { target: EventTarget | null; preventDefault(): void }>(
  then?: (event: E) => void,
) {
  return (event: E) => {
    if ((event.target as Element | null)?.closest?.(".unsaved-toast")) event.preventDefault();
    then?.(event);
  };
}

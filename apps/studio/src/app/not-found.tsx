import DefaultNotFound from "next/dist/client/components/builtin/not-found";
import { DesktopFlag } from "@/components/app/desktop-flag";

// Sem isto, um endereço inexistente no aplicativo deixa a janela sem área de arrastar (e ela não tem barra de título).
// Fica aqui porque esta página não passa pelo layout do site nem pelo `globals.css`.
const STRIP_CSS = `[data-desktop] .drag-strip{position:fixed;top:0;left:0;right:0;height:max(48px,env(titlebar-area-height,48px));-webkit-app-region:drag}`;

/** 404 de endereço que nenhuma rota atende: no navegador, igual à página padrão do Next. */
export default function NotFound() {
  return (
    <>
      <DesktopFlag />
      <style>{STRIP_CSS}</style>
      <div aria-hidden="true" className="drag-strip" />
      <DefaultNotFound />
    </>
  );
}

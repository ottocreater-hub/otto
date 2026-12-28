/**
 * Safari antes do 26.2 não tem `field-sizing: content`: a caixa de texto não cresce sozinha e o título, o
 * gancho ou a dica dele aparecem cortados no iPhone. Onde o navegador já faz isso, não mexe em nada.
 */
export function fitTextarea(node: HTMLTextAreaElement | null) {
  if (!node || CSS.supports("field-sizing", "content")) return;
  const fit = () => {
    node.style.height = `${textHeight(node)}px`;
  };
  fit();
  // Virar o celular muda a largura e, com ela, o número de linhas.
  window.addEventListener("resize", fit);
  return () => window.removeEventListener("resize", fit);
}

/**
 * Mede numa cópia fora do fluxo. Mexer na própria caixa empurra o que está abaixo, o navegador com âncora
 * de rolagem compensa e a ficha anda. Na caixa vazia vale a altura da dica, que o Safari não conta.
 */
function textHeight(node: HTMLTextAreaElement) {
  const copy = node.cloneNode() as HTMLTextAreaElement;
  copy.removeAttribute("id");
  copy.setAttribute("aria-hidden", "true");
  copy.value = node.value || node.placeholder;
  Object.assign(copy.style, {
    position: "absolute",
    visibility: "hidden",
    height: "auto",
    width: `${node.offsetWidth}px`,
  });
  // Antes da caixa, para não mudar quem é o último filho (os espaçamentos dependem disso).
  node.before(copy);
  const height = copy.scrollHeight;
  copy.remove();
  return height;
}

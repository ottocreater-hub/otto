/**
 * Safari antes do 26.2 não tem `field-sizing: content`: a caixa de texto não cresce sozinha e o título ou o
 * gancho aparecem cortados no iPhone. Onde o navegador já faz isso, não mexe em nada.
 */
export function fitTextarea(node: HTMLTextAreaElement | null) {
  if (!node || CSS.supports("field-sizing", "content")) return;
  const fit = () => {
    // A margem guarda o lugar enquanto mede, para a ficha não pular de posição.
    node.style.marginBottom = `${node.offsetHeight}px`;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
    node.style.marginBottom = "";
  };
  fit();
  // Virar o celular muda a largura e, com ela, o número de linhas.
  window.addEventListener("resize", fit);
  return () => window.removeEventListener("resize", fit);
}

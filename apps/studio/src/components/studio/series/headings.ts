/** Os primeiros títulos do roteiro (`#` a `###`): a "estrutura" de um modelo próprio. */
export function scriptHeadings(script: string, max = 3): string[] {
  return script
    .split("\n")
    .flatMap((line) => {
      const title = /^#{1,3}\s+(.+)$/
        .exec(line.trim())?.[1]
        // o título vai como texto corrido: sem as marcas de negrito, itálico e afins
        ?.replace(/\\(?=\p{P})|[*_`~]/gu, "")
        .trim();
      return title ? [title] : [];
    })
    .slice(0, max);
}

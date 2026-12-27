import { memo, type Ref } from "react";
import { LINE_HEIGHT, type PromptBlock, type Run } from "@/lib/cards/teleprompter";
import { cn } from "@/lib/utils";

/** Texto puro, sempre: o que parecer HTML ou link aparece escrito. */
function Runs({ runs, bold }: { runs: Run[]; bold: boolean }) {
  return runs.map((run, index) => (
    <span
      key={index}
      className={cn(
        bold && run.bold && "font-extrabold",
        run.italic && "italic",
        run.strike && "line-through",
      )}
    >
      {run.text}
    </span>
  ));
}

/** Indicação discreta: metade da fala, nunca menor que 15 px. */
const cueSize = (size: number) => Math.max(15, size / 2);

/**
 * O roteiro em blocos. Cada filho direto é um bloco: é por eles que o modo gravação acha de novo o
 * lugar depois de mudar a letra ou girar o aparelho.
 */
export const RecorderScript = memo(function RecorderScript({
  blocks,
  size,
  hookLabel,
  ref,
}: {
  blocks: PromptBlock[];
  size: number;
  hookLabel: string;
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div ref={ref} className="relative flex flex-col [overflow-wrap:anywhere]">
      {blocks.map((block, index) => {
        const previous = blocks[index - 1];
        // O respiro entra por dentro do bloco (padding), para as posições somarem certo.
        const gap =
          !previous || ("tight" in block && block.tight)
            ? 0
            : previous.kind === "cue"
              ? size * 0.4
              : size * 0.65;

        if (block.kind === "rule")
          return (
            <div key={index} style={{ paddingTop: gap }}>
              <hr className="w-16 border-t-2 border-border" />
            </div>
          );

        if (block.kind === "hook")
          return (
            <div key={index}>
              <p
                className="pb-[0.4em] font-medium text-muted-foreground"
                style={{ fontSize: cueSize(size) }}
              >
                {hookLabel}
              </p>
              <p className="font-semibold" style={{ fontSize: size, lineHeight: LINE_HEIGHT }}>
                <Runs runs={block.runs} bold />
              </p>
            </div>
          );

        const cue = block.kind === "cue";
        const fontSize = cue ? cueSize(size) : size;
        return (
          <div
            key={index}
            className={cn("flex gap-[0.4em]", cue && "text-muted-foreground")}
            style={{
              paddingTop: gap,
              paddingLeft: block.depth * size,
              fontSize,
              lineHeight: cue ? 1.4 : LINE_HEIGHT,
            }}
          >
            {block.marker ? (
              <span className="shrink-0 text-muted-foreground tabular-nums">{block.marker}</span>
            ) : null}
            <p className={cn("min-w-0 whitespace-pre-wrap", cue ? "font-medium" : "font-semibold")}>
              <Runs runs={block.runs} bold={!cue} />
            </p>
          </div>
        );
      })}
    </div>
  );
});

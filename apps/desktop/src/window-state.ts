export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  maximized: boolean;
}

/** Cabe em metade da tela de um MacBook e nunca cai no layout de celular do site. */
export const MIN_SIZE = { width: 720, height: 560 };
export const DEFAULT_STATE: WindowState = { width: 1280, height: 800, maximized: false };

/** Quanto da janela precisa aparecer em alguma tela para a posição salva valer. */
const VISIBLE = { width: 120, height: 40 };

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Lê o que foi salvo sem confiar nele: o arquivo pode estar corrompido ou citar um monitor que não
 * está mais ligado. `areas` é a área útil de cada tela, a principal primeiro.
 */
export function restoreWindowState(saved: unknown, areas: Area[]): WindowState {
  const value = (typeof saved === "object" && saved !== null ? saved : {}) as Record<
    string,
    unknown
  >;
  const { x, y } = value;
  const position = isNumber(x) && isNumber(y) ? { x: Math.round(x), y: Math.round(y) } : null;
  const screen =
    position &&
    areas.find(
      (area) =>
        overlap(position.x, DEFAULT_STATE.width, area.x, area.width, value.width) >=
          VISIBLE.width &&
        position.y >= area.y &&
        position.y <= area.y + area.height - VISIBLE.height,
    );
  const bounds = screen ?? areas[0];
  const size = (saved: unknown, fallback: number, min: number, max: number | undefined) => {
    const wanted = isNumber(saved) ? Math.round(saved) : fallback;
    return Math.max(min, Math.min(wanted, max ?? wanted));
  };

  return {
    width: size(value.width, DEFAULT_STATE.width, MIN_SIZE.width, bounds?.width),
    height: size(value.height, DEFAULT_STATE.height, MIN_SIZE.height, bounds?.height),
    ...(screen ? position : {}),
    maximized: value.maximized === true,
  };
}

function overlap(
  start: number,
  fallback: number,
  areaStart: number,
  areaLength: number,
  length: unknown,
): number {
  const end = start + (isNumber(length) ? length : fallback);
  return Math.min(end, areaStart + areaLength) - Math.max(start, areaStart);
}

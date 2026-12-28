/**
 * Tira da foto o local (GPS), os dados da câmera, o autor e os comentários, SEM recomprimir: os bytes da imagem são
 * copiados como vieram. Funciona por lista do que FICA (o necessário para desenhar); o resto sai, inclusive o que
 * vem grudado depois do fim do arquivo (o vídeo de uma "foto em movimento" também guarda o local).
 *
 * Fica: a imagem, a rotação (só ela, num Exif mínimo), o perfil de cor e a animação (GIF, WebP, PNG animado).
 * `null` = arquivo que não deu para ler com segurança (cortado, malformado, de outro tipo ou com blocos demais):
 * não guarde.
 */

import type { ImageMimeType } from "./creators";

export type CleanImage = { bytes: Uint8Array<ArrayBuffer>; mime: ImageMimeType };

/**
 * Teto de blocos por arquivo (segmentos, blocos e sub-blocos, inclusive os ignorados). Foto de verdade fica abaixo;
 * milhões de blocos minúsculos só servem para gastar a memória de quem lê.
 */
const MAX_BLOCKS = 50_000;

/** Conta um bloco; `false` quando passou do teto. */
type Count = () => boolean;

export function stripImageMetadata(input: Uint8Array): CleanImage | null {
  const run = (mime: ImageMimeType, parts: Uint8Array[] | null): CleanImage | null =>
    parts ? { bytes: concat(parts), mime } : null;
  let left = MAX_BLOCKS;
  const count: Count = () => left-- > 0;

  if (matches(input, 0, [0xff, 0xd8, 0xff])) return run("image/jpeg", jpeg(input, count));
  if (matches(input, 0, PNG_SIGNATURE)) return run("image/png", png(input, count));
  if (ascii(input, 0, 6) === "GIF87a" || ascii(input, 0, 6) === "GIF89a")
    return run("image/gif", gif(input, count));
  if (ascii(input, 0, 4) === "RIFF" && ascii(input, 8, 4) === "WEBP")
    return run("image/webp", webp(input, count));
  return null;
}

// ---------------------------------------------------------------------------------------------------------------- JPEG

function jpeg(b: Uint8Array, count: Count): Uint8Array[] | null {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  /** Onde entra o Exif mínimo: depois do JFIF, se houver; senão logo depois do começo. */
  let exifAt = 1;
  let orientation: number | null = null;
  let sawExif = false;
  let sawFrame = false;
  let sawScan = false;
  let i = 2;

  for (;;) {
    if (!count()) return null;
    // Alguns aparelhos deixam zeros entre um bloco e outro: não são copiados.
    while (b[i] === 0x00) i += 1;
    if (b[i] !== 0xff) return null;
    while (b[i] === 0xff) i += 1;
    const marker = b[i];
    i += 1;
    if (marker === undefined) return null;

    if (marker === 0xd9) {
      if (!sawScan) return null;
      parts.push(Uint8Array.of(0xff, 0xd9));
      break; // o que vier depois do fim não é copiado
    }
    if (marker === 0x01) continue; // TEM, sem conteúdo
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) return null;

    if (i + 2 > b.length) return null;
    const length = u16(b, i);
    if (length < 2 || i + length > b.length) return null;
    const segment = b.subarray(i - 2, i + length);
    const data = b.subarray(i + 2, i + length);
    i += length;

    if (marker === 0xe0) {
      // JFIF sem a miniatura (ela pode mostrar a foto antes do corte). JFXX e outros saem.
      if (ascii(data, 0, 5) === "JFIF\0" && data.length >= 14) {
        const jfif = new Uint8Array(18);
        jfif.set([0xff, 0xe0, 0x00, 0x10]);
        jfif.set(data.subarray(0, 12), 4);
        parts.push(jfif);
        exifAt = parts.length;
      }
    } else if (marker === 0xe1) {
      if (!sawExif && ascii(data, 0, 6) === "Exif\0\0") {
        sawExif = true;
        orientation = readOrientation(data.subarray(6));
      }
    } else if (marker === 0xe2) {
      if (ascii(data, 0, 12) === "ICC_PROFILE\0") parts.push(segment);
    } else if (marker === 0xee) {
      // Adobe: diz como as cores estão codificadas (CMYK/YCCK). Só os 12 bytes que o formato define.
      if (ascii(data, 0, 5) === "Adobe" && data.length >= 12) {
        const adobe = new Uint8Array(16);
        adobe.set([0xff, 0xee, 0x00, 0x0e]);
        adobe.set(data.subarray(0, 12), 4);
        parts.push(adobe);
      }
    } else if (marker >= 0xc0 && marker <= 0xdf) {
      // Blocos que o desenho da imagem usa: SOF, DHT, DAC, DQT, DNL, DRI, DHP, EXP e SOS.
      parts.push(segment);
      if (marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) sawFrame = true;
      if (marker === 0xda) {
        if (!sawFrame) return null;
        const end = endOfScan(b, i);
        if (end === null) return null;
        parts.push(b.subarray(i, end));
        i = end;
        sawScan = true;
      }
    }
    // Qualquer outro (APP3 a APP15, comentário, extensões) sai.
  }

  if (orientation !== null) {
    const tiff = orientationTiff(orientation);
    const exif = new Uint8Array(10 + tiff.length);
    exif.set([0xff, 0xe1, 0x00, 8 + tiff.length, 0x45, 0x78, 0x69, 0x66, 0, 0]);
    exif.set(tiff, 10);
    parts.splice(exifAt, 0, exif);
  }
  return parts;
}

/** Fim dos dados comprimidos: o primeiro marcador que não seja byte escapado, reinício ou preenchimento. */
function endOfScan(b: Uint8Array, from: number): number | null {
  let j = from;
  for (;;) {
    j = b.indexOf(0xff, j);
    if (j < 0 || j + 1 >= b.length) return null;
    const next = b[j + 1]!;
    if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) j += 2;
    else if (next === 0xff) j += 1;
    else return j;
  }
}

// ----------------------------------------------------------------------------------------------------------------- PNG

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Blocos que mudam o que se vê (imagem, cor, transparência, tamanho e animação). Texto, data e Exif saem. */
const PNG_KEEP = new Set([
  "IHDR",
  "PLTE",
  "IDAT",
  "IEND",
  "tRNS",
  "cHRM",
  "gAMA",
  "iCCP",
  "sBIT",
  "sRGB",
  "cICP",
  // O padrão fechou como mDCV e cLLI; os nomes do rascunho também aparecem em arquivos.
  "mDCV",
  "cLLI",
  "mDCv",
  "cLLi",
  "bKGD",
  "pHYs",
  "acTL",
  "fcTL",
  "fdAT",
]);

function png(b: Uint8Array, count: Count): Uint8Array[] | null {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let orientation: number | null = null;
  let firstData = -1;
  let i = 8;

  for (;;) {
    if (i + 12 > b.length || !count()) return null;
    const length = u32(b, i);
    const type = ascii(b, i + 4, 4);
    const end = i + 12 + length;
    if (end > b.length || !/^[A-Za-z]{4}$/.test(type)) return null;
    if (i === 8 && (type !== "IHDR" || length !== 13)) return null;

    if (PNG_KEEP.has(type)) {
      if (type === "IDAT" && firstData < 0) firstData = parts.length;
      parts.push(b.subarray(i, end));
    } else if (type === "eXIf") {
      orientation ??= readOrientation(b.subarray(i + 8, end - 4));
    } else if (type[0] === type[0]!.toUpperCase()) {
      return null; // bloco obrigatório que não conhecemos: não dá para ler com segurança
    }
    i = end;
    if (type === "IEND") break;
  }

  if (firstData < 0) return null;
  if (orientation !== null)
    parts.splice(firstData, 0, pngChunk("eXIf", orientationTiff(orientation)));
  return parts;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let k = 0; k < 4; k += 1) out[4 + k] = type.charCodeAt(k);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// ----------------------------------------------------------------------------------------------------------------- GIF

function gif(b: Uint8Array, count: Count): Uint8Array[] | null {
  if (b.length < 13) return null;
  const colors = (flags: number) => (flags & 0x80 ? 3 * (2 << (flags & 0x07)) : 0);
  let i = 13 + colors(b[10]!);
  if (i > b.length) return null;
  const parts: Uint8Array[] = [b.subarray(0, i)];
  /** O "controle gráfico" (tempo e transparência) vale para o próximo quadro: entra junto com ele. */
  let control: Uint8Array | null = null;
  let frames = 0;

  for (;;) {
    const block = b[i];
    if (block === 0x3b) break; // fim; o que vier depois não é copiado
    if (!count()) return null;
    if (block === 0x21) {
      const label = b[i + 1];
      const end = skipSubBlocks(b, i + 2, count);
      if (label === undefined || end === null) return null;
      if (label === 0xf9) {
        if (b[i + 2] !== 4 || end !== i + 8) return null;
        control = b.subarray(i, end);
      } else if (label === 0x01) {
        control = null; // texto desenhado pelo próprio GIF: nenhum navegador mostra, e é texto
      } else if (label === 0xff && b[i + 2] === 11) {
        const app = ascii(b, i + 3, 11);
        if (app === "ICCRGBG1012") parts.push(b.subarray(i, end));
        else if (app === "NETSCAPE2.0" || app === "ANIMEXTS1.0") {
          const loop = loopExtension(b, i, end);
          if (loop) parts.push(loop);
        }
      }
      i = end;
    } else if (block === 0x2c) {
      if (i + 10 > b.length) return null;
      const data = i + 10 + colors(b[i + 9]!) + 1; // +1: tamanho mínimo do código LZW
      const end = skipSubBlocks(b, data, count);
      if (end === null) return null;
      if (control) parts.push(control);
      control = null;
      parts.push(b.subarray(i, end));
      frames += 1;
      i = end;
    } else {
      return null;
    }
  }

  if (frames === 0) return null;
  parts.push(Uint8Array.of(0x3b));
  return parts;
}

/** Índice logo depois do bloco de tamanho zero que fecha a sequência; `null` se o arquivo acaba antes ou passa do teto. */
function skipSubBlocks(b: Uint8Array, from: number, count: Count): number | null {
  let j = from;
  for (;;) {
    const size = b[j];
    if (size === undefined) return null;
    j += 1 + size;
    if (size === 0) return j;
    if (!count()) return null;
  }
}

/** Só o "quantas vezes repetir"; o resto da extensão sai. */
function loopExtension(b: Uint8Array, start: number, end: number): Uint8Array | null {
  for (let j = start + 14; j < end - 1; j += 1 + b[j]!) {
    if (b[j] === 3 && b[j + 1] === 1) {
      const out = new Uint8Array(19);
      out.set(b.subarray(start, start + 14));
      out.set(b.subarray(j, j + 4), 14);
      return out;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------- WebP

const WEBP_EXIF_FLAG = 0x08;
const WEBP_XMP_FLAG = 0x04;

function webp(b: Uint8Array, count: Count): Uint8Array[] | null {
  if (b.length < 12) return null;
  const end = 8 + u32le(b, 4);
  if (end < 12 || end > b.length) return null;

  const chunks: Uint8Array[] = [];
  let extended: Uint8Array | null = null;
  let orientation: number | null = null;
  let hasImage = false;

  const read = riffChunks(b, 12, end, count);
  if (!read) return null;
  for (const { type, data } of read) {
    if (type === "VP8X") {
      if (extended || data.length < 10) return null;
      extended = riffChunk("VP8X", data.subarray(0, 10));
      extended[8] = extended[8]! & ~(WEBP_EXIF_FLAG | WEBP_XMP_FLAG);
      chunks.push(extended);
    } else if (type === "ICCP" || type === "ANIM" || type === "ALPH") {
      chunks.push(riffChunk(type, data));
    } else if (type === "VP8 " || type === "VP8L") {
      hasImage = true;
      chunks.push(riffChunk(type, data));
    } else if (type === "ANMF") {
      const frame = webpFrame(data, count);
      if (!frame) return null;
      hasImage = true;
      chunks.push(frame);
    } else if (type === "EXIF") {
      // Há quem grave o prefixo "Exif\0\0" do JPEG aqui dentro.
      orientation ??= readOrientation(ascii(data, 0, 6) === "Exif\0\0" ? data.subarray(6) : data);
    }
  }
  if (!hasImage) return null;

  // Sem o VP8X nenhum leitor olha o EXIF, então não há rotação a guardar.
  if (orientation !== null && extended) {
    extended[8] = extended[8]! | WEBP_EXIF_FLAG;
    chunks.push(riffChunk("EXIF", orientationTiff(orientation)));
  }

  const size = 4 + chunks.reduce((sum, c) => sum + c.length, 0);
  const header = new Uint8Array(12);
  header.set([0x52, 0x49, 0x46, 0x46]);
  new DataView(header.buffer).setUint32(4, size, true);
  header.set([0x57, 0x45, 0x42, 0x50], 8);
  return [header, ...chunks];
}

/** Um quadro da animação: 16 bytes de posição e tempo e, dentro, só a imagem e a transparência. */
function webpFrame(data: Uint8Array, count: Count): Uint8Array | null {
  if (data.length < 16) return null;
  const inner = riffChunks(data, 16, data.length, count);
  if (!inner) return null;
  const keep = inner.filter((c) => c.type === "ALPH" || c.type === "VP8 " || c.type === "VP8L");
  if (!keep.some((c) => c.type !== "ALPH")) return null;
  return riffChunk(
    "ANMF",
    concat([data.subarray(0, 16), ...keep.map((c) => riffChunk(c.type, c.data))]),
  );
}

function riffChunks(
  b: Uint8Array,
  from: number,
  end: number,
  count: Count,
): { type: string; data: Uint8Array }[] | null {
  const out: { type: string; data: Uint8Array }[] = [];
  let i = from;
  while (i < end) {
    if (i + 8 > end || !count()) return null;
    const size = u32le(b, i + 4);
    const dataEnd = i + 8 + size;
    if (dataEnd > end) return null;
    out.push({ type: ascii(b, i, 4), data: b.subarray(i + 8, dataEnd) });
    i = dataEnd + (size & 1); // bloco de tamanho ímpar tem um byte de enchimento
  }
  return out;
}

function riffChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + data.length + (data.length & 1));
  for (let k = 0; k < 4; k += 1) out[k] = type.charCodeAt(k);
  new DataView(out.buffer).setUint32(4, data.length, true);
  out.set(data, 8);
  return out;
}

// ------------------------------------------------------------------------------------------------------------- Rotação

/** Rotação (2 a 8) de um bloco TIFF/Exif; `null` se não há, se é a normal (1) ou se não deu para ler. */
function readOrientation(tiff: Uint8Array): number | null {
  const order = ascii(tiff, 0, 2);
  if (tiff.length < 8 || (order !== "II" && order !== "MM")) return null;
  const little = order === "II";
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  if (view.getUint16(2, little) !== 42) return null;
  const directory = view.getUint32(4, little);
  if (directory + 2 > tiff.length) return null;
  const count = view.getUint16(directory, little);
  for (let k = 0; k < count; k += 1) {
    const entry = directory + 2 + k * 12;
    if (entry + 12 > tiff.length) return null;
    if (view.getUint16(entry, little) !== 0x0112) continue;
    const type = view.getUint16(entry + 2, little);
    const value =
      type === 3
        ? view.getUint16(entry + 8, little)
        : type === 4
          ? view.getUint32(entry + 8, little)
          : 0;
    return value >= 2 && value <= 8 ? value : null;
  }
  return null;
}

/** O menor TIFF possível: um único campo, a rotação. */
function orientationTiff(orientation: number): Uint8Array {
  return Uint8Array.of(
    ...[0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08], // "MM", 42, diretório no byte 8
    ...[0x00, 0x01], // um campo
    ...[0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00],
    ...[0x00, 0x00, 0x00, 0x00], // não há outro diretório
  );
}

// --------------------------------------------------------------------------------------------------------------- Bytes

function matches(b: Uint8Array, at: number, signature: readonly number[]): boolean {
  return signature.every((byte, k) => b[at + k] === byte);
}

function ascii(b: Uint8Array, at: number, length: number): string {
  return String.fromCharCode(...b.subarray(at, at + length));
}

const u16 = (b: Uint8Array, i: number) => b[i]! * 0x100 + b[i + 1]!;
const u32 = (b: Uint8Array, i: number) => u16(b, i) * 0x10000 + u16(b, i + 2);
const u32le = (b: Uint8Array, i: number) =>
  b[i]! + b[i + 1]! * 0x100 + b[i + 2]! * 0x10000 + b[i + 3]! * 0x1000000;

function concat(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

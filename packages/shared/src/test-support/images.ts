/**
 * Imagens minúsculas (6x4) com dados FALSOS de local, câmera, autor e comentário, só para testes.
 * Todo texto que NÃO pode sobrar depois da limpeza começa com "SEGREDO".
 */

const BASE_JPEG =
  "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0o" +
  "MCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgo" +
  "KCgoKCgoKCj/wAARCAAEAAYDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAbEAACAwADAAAAAAAA" +
  "AAAAAAABAgADBBESIf/EABUBAQEAAAAAAAAAAAAAAAAAAAQH/8QAHhEAAQMEAwAAAAAAAAAAAAAAAQADBAUTISJR" +
  "kbH/2gAMAwEAAhEDEQA/AI5g3X17dqIQqLc4CgcADsfBERGTJb947nsql07DAA5Pq//Z";
const BASE_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAYAAAAECAIAAAAiZtkUAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAV0lEQVQImQFM" +
  "ALP/AAoK/zIK9VoK64IK4aoK19IKzQD6CsMiCrlKCq9yCqWaCpvCCpEA6gqHEgp9OgpzYgppigpfsgpVANoKSwIK" +
  "QSoKN1IKLXoKI6IKGUPUGSGnJooMAAAAAElFTkSuQmCC";
const BASE_GIF =
  "R0lGODlhBgAEAIQAAExpcbIKVUoKr6oK14IK4aIKGeoKh3oKI2IKadIKzdoKS1oK6yoKN3IKpQIKQYoKXxIKfTIK" +
  "9foKw8IKkToKc5oKmwoK/yIKuVIKLQAAAAAAAAAAAAAAAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQF" +
  "CgAAACwAAAAABgAEAAAFFKAVLcSQSJfQVJMBUcgTKA6DHUUIACH5BAUUAAAALAAAAAAGAAQAhExpcbjIw2DIGVjI" +
  "mxDILZDIzejIN2jI1zDIpZjISzjII0jIXxjI6yDIaXDIVcjI//jIc8DIQYDIkajIh/DI9dDIfeDIuUDI4QjIrwAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAUU4EMx11EEFoYM0lRBzeIkkUEoQggAOw==";
const BASE_WEBP =
  "UklGRjoAAABXRUJQVlA4TC0AAAAvBcAAALmM6H/sIqL/ATVtGzC9y5/xhiAWTP6R5E8Wglgw8fcaU28xATRKsQMA";
const BASE_WEBP_ANIM =
  "UklGRsAAAABXRUJQVlA4WAoAAAACAAAABQAAAwAAQU5JTQYAAAD/////AABBTk1GRgAAAAAAAAAAAAUAAAMAAGQA" +
  "AAJWUDhMLQAAAC8FwAAAuYzof+wiov8BNW0bML3Ln/GGIBZM/pHkTxaCWDDx9xpTbzEBNEqxAwBBTk1GRgAAAAAA" +
  "AAAAAAUAAAMAAMgAAABWUDhMLgAAAC8FwAAAuYzof+wiov8BhWwjQOdPdl4/gkAg0cmfYpwRxIKJv9eYeosJYEOK" +
  "HQA=";

export const SECRET = "SEGREDO";

const text = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const base = (b64: string) => text(atob(b64));

export function join(...parts: (Uint8Array | readonly number[])[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const be = (n: number, size: 2 | 4) =>
  Array.from({ length: size }, (_, k) => Math.floor(n / 256 ** (size - 1 - k)) % 256);
const le = (n: number, size: 2 | 3 | 4) =>
  Array.from({ length: size }, (_, k) => Math.floor(n / 256 ** k) % 256);

/** TIFF/Exif com fabricante, rotação, autor e um bloco de GPS (coordenadas inventadas). */
export function fakeExif(orientation: number, order: "II" | "MM" = "II") {
  const n = (value: number, size: 2 | 4) => (order === "II" ? le(value, size) : be(value, size));
  const entry = (tag: number, type: number, count: number, value: number[]) => [
    ...n(tag, 2),
    ...n(type, 2),
    ...n(count, 4),
    ...value,
    ...Array<number>(4 - value.length).fill(0),
  ];
  const make = text("SEGREDO-CAMERA\0");
  const artist = text("SEGREDO-AUTOR\0");
  const datum = text("SEGREDO-GPS\0");
  const ifd0At = 8;
  const makeAt = ifd0At + 2 + 4 * 12 + 4;
  const artistAt = makeAt + make.length;
  const gpsAt = artistAt + artist.length;
  const datumAt = gpsAt + 2 + 5 * 12 + 4;
  const latitudeAt = datumAt + datum.length;
  const longitudeAt = latitudeAt + 24;
  const degrees = (d: number, m: number, s: number) =>
    [d, m, s].flatMap((v) => [...n(v, 4), ...n(1, 4)]);
  return join(
    text(order),
    n(42, 2),
    n(ifd0At, 4),
    n(4, 2),
    entry(0x010f, 2, make.length, n(makeAt, 4)),
    entry(0x0112, 3, 1, n(orientation, 2)),
    entry(0x013b, 2, artist.length, n(artistAt, 4)),
    entry(0x8825, 4, 1, n(gpsAt, 4)),
    n(0, 4),
    make,
    artist,
    n(5, 2),
    entry(0x0001, 2, 2, [0x4e, 0]),
    entry(0x0002, 5, 3, n(latitudeAt, 4)),
    entry(0x0003, 2, 2, [0x45, 0]),
    entry(0x0004, 5, 3, n(longitudeAt, 4)),
    entry(0x0012, 2, datum.length, n(datumAt, 4)),
    n(0, 4),
    datum,
    degrees(12, 34, 56),
    degrees(45, 43, 21),
  );
}

export const jpegSegment = (marker: number, data: Uint8Array) =>
  join([0xff, marker], be(data.length + 2, 2), data);

export const FAKE_ICC = join(text("ICC_PROFILE\0"), [1, 1], text("PERFIL-DE-COR"));

/** JPEG com tudo o que um aparelho costuma gravar, mais um "vídeo" grudado depois do fim. */
export function dirtyJpeg(orientation = 6) {
  const clean = base(BASE_JPEG);
  // o JFIF do original (se houver) é trocado pelo falso abaixo
  const rest = clean[3] === 0xe0 ? 4 + clean[4]! * 256 + clean[5]! : 2;
  return join(
    [0xff, 0xd8],
    // JFIF com miniatura de 1x1 (três bytes), que também tem de sair
    jpegSegment(0xe0, join(text("JFIF\0"), [1, 1, 0, 0, 1, 0, 1, 1, 1], [9, 9, 9])),
    jpegSegment(0xe1, join(text("Exif\0\0"), fakeExif(orientation))),
    jpegSegment(0xe1, text("http://ns.adobe.com/xap/1.0/\0<x>SEGREDO-XMP-GPS</x>")),
    jpegSegment(0xe2, FAKE_ICC),
    jpegSegment(0xe2, text("MPF\0SEGREDO-MPF")),
    jpegSegment(0xed, text("Photoshop 3.0\0SEGREDO-IPTC-CIDADE")),
    jpegSegment(0xfe, text("SEGREDO-COMENTARIO")),
    clean.subarray(rest),
    text("ftypmp42 SEGREDO-VIDEO-COM-LOCAL"),
  );
}

export function pngChunk(type: string, data: Uint8Array) {
  const body = join(text(type), data);
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return join(be(data.length, 4), body, be((crc ^ 0xffffffff) >>> 0, 4));
}

export function pngChunks(png: Uint8Array) {
  const out: { type: string; data: Uint8Array; all: Uint8Array }[] = [];
  for (let i = 8; i + 12 <= png.length;) {
    const length = new DataView(png.buffer, png.byteOffset + i).getUint32(0);
    const all = png.subarray(i, i + 12 + length);
    out.push({
      type: String.fromCharCode(...all.subarray(4, 8)),
      data: all.subarray(8, 8 + length),
      all,
    });
    i += 12 + length;
  }
  return out;
}

const textChunks = () =>
  join(
    pngChunk("tEXt", text("Author\0SEGREDO-AUTOR")),
    pngChunk("zTXt", text("Comment\0\0SEGREDO-COMENTARIO")),
    pngChunk("iTXt", text("XML:com.adobe.xmp\0\0\0\0\0<x>SEGREDO-XMP-GPS</x>")),
    pngChunk("tIME", Uint8Array.of(7, 234, 1, 2, 3, 4, 5)),
    pngChunk("prVt", text("SEGREDO-PRIVADO")),
  );

export function dirtyPng(orientation = 6) {
  const [header, ...rest] = pngChunks(base(BASE_PNG));
  return join(
    base(BASE_PNG).subarray(0, 8),
    header!.all,
    textChunks(),
    pngChunk("eXIf", fakeExif(orientation, "MM")),
    ...rest.map((c) => c.all),
    text("SEGREDO-DEPOIS-DO-FIM"),
  );
}

/** PNG animado de dois quadros (os dois iguais), com os mesmos dados falsos. */
export function dirtyApng() {
  const chunks = pngChunks(base(BASE_PNG));
  const header = chunks[0]!;
  const data = chunks.find((c) => c.type === "IDAT")!.data;
  const frame = (sequence: number) =>
    pngChunk(
      "fcTL",
      join(be(sequence, 4), be(6, 4), be(4, 4), be(0, 4), be(0, 4), [0, 1, 0, 10, 0, 0]),
    );
  return join(
    base(BASE_PNG).subarray(0, 8),
    header.all,
    pngChunk("acTL", join(be(2, 4), be(0, 4))),
    textChunks(),
    frame(0),
    pngChunk("IDAT", data),
    frame(1),
    pngChunk("fdAT", join(be(2, 4), data)),
    pngChunk("IEND", new Uint8Array()),
  );
}

/** GIF animado (2 quadros, repete sempre) com comentário e XMP. */
export function dirtyGif() {
  const clean = base(BASE_GIF);
  const flags = clean[10]!;
  const after = 13 + (flags & 0x80 ? 3 * (2 << (flags & 7)) : 0);
  const block = (label: number, ...data: Uint8Array[]) =>
    join([0x21, label], ...data.map((d) => join([d.length], d)), [0]);
  return join(
    clean.subarray(0, after),
    block(0xfe, text("SEGREDO-COMENTARIO")),
    block(0xff, text("XMP DataXMP"), text("<x>SEGREDO-XMP-GPS</x>")),
    clean.subarray(after),
    text("SEGREDO-DEPOIS-DO-FIM"),
  );
}

export function riffChunk(type: string, data: Uint8Array) {
  return join(text(type), le(data.length, 4), data, data.length % 2 ? [0] : []);
}

export function webpChunks(webp: Uint8Array) {
  const out: { type: string; data: Uint8Array }[] = [];
  const end = 8 + new DataView(webp.buffer, webp.byteOffset + 4).getUint32(0, true);
  for (let i = 12; i + 8 <= end;) {
    const size = new DataView(webp.buffer, webp.byteOffset + i + 4).getUint32(0, true);
    out.push({
      type: String.fromCharCode(...webp.subarray(i, i + 4)),
      data: webp.subarray(i + 8, i + 8 + size),
    });
    i += 8 + size + (size % 2);
  }
  return out;
}

const riff = (...chunks: Uint8Array[]) => {
  const body = join(text("WEBP"), ...chunks);
  return join(text("RIFF"), le(body.length, 4), body);
};

/** WebP (parado ou animado) no formato estendido, com Exif/GPS, XMP e um bloco desconhecido. */
export function dirtyWebp(orientation = 6, animated = false) {
  const chunks = webpChunks(base(animated ? BASE_WEBP_ANIM : BASE_WEBP)).filter(
    (c) => c.type !== "VP8X",
  );
  // bits: 0x08 Exif, 0x04 XMP, 0x02 animação
  const header = riffChunk(
    "VP8X",
    join([0x0c | (animated ? 0x02 : 0), 0, 0, 0], le(5, 3), le(3, 3)),
  );
  return join(
    riff(
      header,
      ...chunks.map((c) => riffChunk(c.type, c.data)),
      riffChunk("EXIF", fakeExif(orientation)),
      riffChunk("XMP ", text("<x>SEGREDO-XMP-GPS</x>")),
      riffChunk("JUNK", text("SEGREDO-DESCONHECIDO")),
    ),
    text("SEGREDO-DEPOIS-DO-FIM"),
  );
}

/** As versões sem nada a limpar, como saem de um codificador comum. */
export const cleanSamples = () => ({
  jpeg: base(BASE_JPEG),
  png: base(BASE_PNG),
  gif: base(BASE_GIF),
  webp: base(BASE_WEBP),
  webpAnim: base(BASE_WEBP_ANIM),
});

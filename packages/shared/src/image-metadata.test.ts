import { describe, expect, it } from "vitest";
import { stripImageMetadata } from "./image-metadata";
import {
  cleanSamples,
  dirtyApng,
  dirtyGif,
  dirtyJpeg,
  dirtyPng,
  dirtyWebp,
  FAKE_ICC,
  fakeExif,
  join,
  jpegSegment,
  pngChunk,
  pngChunks,
  riffChunk,
  SECRET,
  webpChunks,
} from "./test-support/images";

const latin = (b: Uint8Array) => Buffer.from(b).toString("latin1");

function clean(input: Uint8Array) {
  const out = stripImageMetadata(input);
  expect(out).not.toBeNull();
  return out!;
}

const DIRTY = {
  "image/jpeg": () => dirtyJpeg(),
  "image/png": () => dirtyPng(),
  "image/gif": () => dirtyGif(),
  "image/webp": () => dirtyWebp(),
} as const;

const ALL: [string, () => Uint8Array][] = [
  ...Object.entries(DIRTY),
  ["png animado", dirtyApng],
  ["webp animado", () => dirtyWebp(6, true)],
];

/** O Exif que sobra: um campo só (a rotação), 26 bytes. */
const onlyOrientation = (o: number) => [
  ..."MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0".split("").map((c) => c.charCodeAt(0)),
  o,
  0,
  0,
  0,
  0,
  0,
  0,
];

describe("stripImageMetadata: o que sai", () => {
  it.each(ALL)("%s: some local, câmera, autor, comentário e o que vem depois do fim", (_, make) => {
    const dirty = make();
    expect(latin(dirty)).toContain(SECRET);
    const out = clean(dirty);
    expect(latin(out.bytes)).not.toContain(SECRET);
    expect(out.bytes.length).toBeLessThan(dirty.length);
  });

  it.each(ALL)("%s: limpar de novo não muda mais nada", (_, make) => {
    const once = clean(make());
    expect(clean(once.bytes).bytes).toEqual(once.bytes);
  });

  it("o tipo vem do conteúdo", () => {
    for (const [mime, make] of Object.entries(DIRTY)) expect(clean(make()).mime).toBe(mime);
  });

  it("não altera os bytes recebidos", () => {
    for (const [, make] of ALL) {
      const input = make();
      const copy = input.slice();
      stripImageMetadata(input);
      expect(input).toEqual(copy);
    }
  });
});

describe("stripImageMetadata: o que fica", () => {
  it("imagem sem nada a limpar sai byte a byte igual", () => {
    for (const sample of Object.values(cleanSamples())) expect(clean(sample).bytes).toEqual(sample);
  });

  it("JPEG: os dados comprimidos são os mesmos e o perfil de cor fica", () => {
    const original = cleanSamples().jpeg;
    const out = clean(dirtyJpeg(1)).bytes;
    const image = (b: Uint8Array) => latin(b).slice(latin(b).indexOf("\xff\xdb"));
    expect(image(out)).toBe(image(original));
    expect(latin(out)).toContain(latin(jpegSegment(0xe2, FAKE_ICC)));
    expect(latin(out)).not.toContain("Exif");
  });

  it.each([2, 3, 4, 5, 6, 7, 8])("guarda só a rotação %i (JPEG, PNG, WebP)", (o) => {
    const jpeg = latin(clean(dirtyJpeg(o)).bytes);
    expect(jpeg).toContain(latin(join([0xff, 0xe1, 0, 34], [69, 120, 105, 102, 0, 0])));
    expect(jpeg).toContain(latin(Uint8Array.from(onlyOrientation(o))));

    const exif = pngChunks(clean(dirtyPng(o)).bytes).filter((c) => c.type === "eXIf");
    expect(exif).toHaveLength(1);
    expect([...exif[0]!.data]).toEqual(onlyOrientation(o));
    // o CRC do bloco novo confere
    expect(exif[0]!.all).toEqual(pngChunk("eXIf", exif[0]!.data));

    const webp = webpChunks(clean(dirtyWebp(o)).bytes);
    expect([...webp.find((c) => c.type === "EXIF")!.data]).toEqual(onlyOrientation(o));
    expect(webp.find((c) => c.type === "VP8X")!.data[0]).toBe(0x08);
  });

  it.each([0, 1, 9, 200])("rotação normal ou inválida (%i): nenhum Exif sobra", (o) => {
    expect(latin(clean(dirtyJpeg(o)).bytes)).not.toContain("Exif");
    expect(pngChunks(clean(dirtyPng(o)).bytes).map((c) => c.type)).not.toContain("eXIf");
    const webp = webpChunks(clean(dirtyWebp(o)).bytes);
    expect(webp.map((c) => c.type)).toEqual(["VP8X", "VP8L"]);
    expect(webp[0]!.data[0]).toBe(0);
  });

  it("Exif ilegível é jogado fora, sem recusar a foto", () => {
    const sample = cleanSamples().jpeg;
    for (const bad of ["Exif\0\0lixo SEGREDO", "Exif\0\0II*\0\xff\xff\xff\xffSEGREDO"]) {
      const data = Uint8Array.from(bad, (c) => c.charCodeAt(0));
      const input = join(sample.subarray(0, 2), jpegSegment(0xe1, data), sample.subarray(2));
      expect(clean(input).bytes).toEqual(sample);
    }
  });

  it("GIF: continua animado, com a repetição e o tempo de cada quadro", () => {
    const original = cleanSamples().gif;
    expect(clean(dirtyGif()).bytes).toEqual(original);
    expect(latin(original)).toContain("NETSCAPE2.0");
  });

  it("PNG animado: blocos da animação ficam, na ordem", () => {
    expect(pngChunks(clean(dirtyApng()).bytes).map((c) => c.type)).toEqual([
      "IHDR",
      "acTL",
      "fcTL",
      "IDAT",
      "fcTL",
      "fdAT",
      "IEND",
    ]);
  });

  it.each(["mDCV", "cLLI", "mDCv", "cLLi"])("PNG: o bloco de brilho %s fica", (type) => {
    const { png } = cleanSamples();
    const withLight = join(
      png.subarray(0, 33),
      pngChunk(type, new Uint8Array(8)),
      png.subarray(33),
    );
    expect(clean(withLight).bytes).toEqual(withLight);
  });

  it("WebP animado: os quadros são os mesmos", () => {
    const frames = (b: Uint8Array) => webpChunks(b).filter((c) => c.type.startsWith("AN"));
    const out = clean(dirtyWebp(1, true)).bytes;
    expect(frames(out)).toEqual(frames(cleanSamples().webpAnim));
    expect(frames(out)).toHaveLength(3);
    expect(webpChunks(out)[0]!.data[0]).toBe(0x02);
  });

  it("WebP: o perfil de cor fica", () => {
    const [vp8x, image] = webpChunks(dirtyWebp(1));
    const body = join(
      Uint8Array.from("WEBP", (c) => c.charCodeAt(0)),
      riffChunk("VP8X", vp8x!.data),
      riffChunk("ICCP", FAKE_ICC),
      riffChunk("VP8L", image!.data),
    );
    const input = join([82, 73, 70, 70, body.length, 0, 0, 0], body);
    expect(webpChunks(clean(input).bytes).map((c) => c.type)).toEqual(["VP8X", "ICCP", "VP8L"]);
  });

  it("zeros soltos entre blocos do JPEG não recusam a foto", () => {
    const sample = cleanSamples().jpeg;
    const input = join(sample.subarray(0, 2), jpegSegment(0xfe, FAKE_ICC), [0, 0, 0]);
    expect(clean(join(input, sample.subarray(2))).bytes).toEqual(sample);
  });
});

describe("stripImageMetadata: recusas", () => {
  it("o que não é JPEG, PNG, GIF ou WebP", () => {
    for (const s of ["", "GIF88a", "BM", "<svg/>", "RIFF\x04\0\0\0WAVE", "....ftypheic"])
      expect(stripImageMetadata(Uint8Array.from(s, (c) => c.charCodeAt(0)))).toBeNull();
  });

  it("só o começo certo não basta", () => {
    for (const head of [
      [0xff, 0xd8, 0xff, 0xe0, 1, 2],
      [0xff, 0xd8, 0xff, 0xd9],
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4],
      [..."GIF89a...."].map((c) => c.charCodeAt(0)),
      [..."RIFF\x04\0\0\0WEBP"].map((c) => c.charCodeAt(0)),
    ])
      expect(stripImageMetadata(Uint8Array.from(head))).toBeNull();
  });

  it("PNG com bloco obrigatório desconhecido", () => {
    const png = cleanSamples().png;
    const input = join(png.subarray(0, 33), pngChunk("ABCD", FAKE_ICC), png.subarray(33));
    expect(stripImageMetadata(input)).toBeNull();
  });

  // Cortar o arquivo em QUALQUER ponto: ou recusa, ou (se o corte caiu no lixo depois do fim) sai limpo.
  it.each(ALL)("%s cortado em qualquer byte: nunca vaza, nunca quebra", (_, make) => {
    const dirty = make();
    const whole = clean(dirty).bytes;
    for (let size = 0; size < dirty.length; size += 1) {
      const out = stripImageMetadata(dirty.subarray(0, size));
      if (out) expect(out.bytes).toEqual(whole);
    }
  });

  it.each(ALL)("%s com bytes trocados ao acaso: nunca lança exceção", (_, make) => {
    const dirty = make();
    let seed = 1;
    const random = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    for (let round = 0; round < 4000; round += 1) {
      const input = dirty.slice();
      for (let k = 0; k <= random(6); k += 1) input[random(input.length)] = random(256);
      expect(() => stripImageMetadata(input)).not.toThrow();
    }
  });

  it("Exif com contagem absurda de campos não trava nem lança", () => {
    const exif = fakeExif(6);
    exif.set([0xff, 0xff], 8);
    const sample = cleanSamples().jpeg;
    const data = join(
      Uint8Array.from("Exif\0\0", (c) => c.charCodeAt(0)),
      exif,
    );
    const input = join(sample.subarray(0, 2), jpegSegment(0xe1, data), sample.subarray(2));
    expect(() => stripImageMetadata(input)).not.toThrow();
  });
});

describe("stripImageMetadata: teto de blocos", () => {
  const repeat = (unit: Uint8Array | readonly number[], times: number) => {
    const out = new Uint8Array(unit.length * times);
    for (let k = 0; k < times; k += 1) out.set(unit, k * unit.length);
    return out;
  };
  const u32le = (b: Uint8Array, at: number, value: number) =>
    new DataView(b.buffer, b.byteOffset).setUint32(at, value, true);
  const withRiffSize = (b: Uint8Array<ArrayBuffer>) => (u32le(b, 4, b.length - 8), b);
  const samples = cleanSamples();
  const empty = new Uint8Array();

  const gifStart = 13 + 3 * (2 << (samples.gif[10]! & 7));
  const inGif = (extra: Uint8Array) =>
    join(samples.gif.subarray(0, gifStart), extra, samples.gif.subarray(gifStart));

  /** Cada um é uma foto válida com `n` blocos a mais, de um jeito diferente. */
  const PADDED: [string, (n: number) => Uint8Array][] = [
    [
      "JPEG",
      (n) => join([0xff, 0xd8], repeat(jpegSegment(0xfe, empty), n), samples.jpeg.subarray(2)),
    ],
    [
      "PNG",
      (n) =>
        join(
          samples.png.subarray(0, -12),
          repeat(pngChunk("prVt", empty), n),
          samples.png.subarray(-12),
        ),
    ],
    ["GIF, extensões", (n) => inGif(repeat([0x21, 0xfe, 0], n))],
    ["GIF, sub-blocos", (n) => inGif(join([0x21, 0xfe], repeat([1, 0x41], n), [0]))],
    ["WebP", (n) => withRiffSize(join(samples.webp, repeat(riffChunk("JUNK", empty), n)))],
    [
      "WebP, dentro de um quadro",
      (n) => {
        const [first] = webpChunks(samples.webpAnim).filter((c) => c.type === "ANMF");
        const frame = riffChunk("ANMF", join(first!.data, repeat(riffChunk("JUNK", empty), n)));
        return withRiffSize(join(samples.webpAnim, frame));
      },
    ],
  ];

  it.each(PADDED)("%s: passa com folga abaixo do teto e é recusado acima", (_, make) => {
    expect(stripImageMetadata(make(49_000))).not.toBeNull();
    expect(stripImageMetadata(make(50_001))).toBeNull();
  });

  it("GIF grande de verdade (10 MB em sub-blocos de 255 bytes) continua passando", () => {
    const block = join([255], new Uint8Array(255));
    const frame = join([0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2], repeat(block, 40_960), [0]);
    const big = join(samples.gif.subarray(0, gifStart), frame, [0x3b]);
    expect(stripImageMetadata(big)?.bytes.length).toBe(big.length);
  });
});

describe("stripImageMetadata: nada aponta para o que saiu do fim", () => {
  const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

  it("JPEG com brilho HDR e vídeo grudados: some o trecho e tudo o que o indicava", () => {
    const { jpeg } = cleanSamples();
    const xmp =
      '<x hdrgm:Version="1.0" GCamera:MotionPhoto="1"><Container:Directory><Item:Semantic="GainMap"/>' +
      "</Container:Directory></x>";
    const dirty = join(
      [0xff, 0xd8],
      jpegSegment(0xe1, ascii(`http://ns.adobe.com/xap/1.0/\0${xmp}`)),
      jpegSegment(0xe1, ascii("http://ns.adobe.com/xmp/extension/\0GContainer HDRGainMap")),
      jpegSegment(0xe2, ascii("urn:iso:std:iso:ts:21496:-1\0\0\0")),
      jpegSegment(0xe2, ascii("MPF\0MM\0*")),
      jpeg.subarray(2),
      jpeg, // o mapa de brilho: uma segunda imagem depois do fim
      ascii("MotionPhoto_Data ftypmp42"),
    );
    const out = clean(dirty).bytes;
    expect(latin(out)).not.toMatch(
      /hdrgm|GainMap|Container|MotionPhoto|urn:iso|MPF|ns\.adobe|ftyp/,
    );
    expect(out).toEqual(jpeg);
  });
});

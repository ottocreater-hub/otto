/** Bytes mínimos que parecem cada formato (só a assinatura importa para o conector). */
export const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("fake-png-body"),
]);
export const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("fake-jpg")]);
export const GIF = Buffer.from("GIF89a-fake-gif");
export const GIF87 = Buffer.from("GIF87a-fake-gif");
export const WEBP = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.from([0x24, 0, 0, 0]),
  Buffer.from("WEBPVP8 fake"),
]);

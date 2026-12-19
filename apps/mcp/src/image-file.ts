import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import { IMAGE_LIMITS, type ImageMimeType } from "@dino/shared/creators";
import { cleanImageName } from "./cards.js";

/** Recusa antes de qualquer envio. A mensagem nunca mostra o conteúdo do arquivo nem o caminho. */
export class ImageFileError extends Error {}

export type ImageFile = {
  bytes: Buffer;
  mimeType: ImageMimeType;
  /** Nome do arquivo sem a pasta, já limpo (sem quebras de linha, até 120 caracteres). O caminho nunca sai daqui. */
  name: string;
};

/**
 * Tipo pelo CONTEÚDO (assinatura do arquivo), nunca pela extensão: isso impede que um texto injetado num cartão faça
 * o Claude mandar uma chave SSH ou outro arquivo qualquer só porque o nome termina em `.png`.
 */
export function detectImageType(head: Buffer): ImageMimeType | null {
  const starts = (sig: number[], at = 0) => sig.every((byte, i) => head[at + i] === byte);
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  // "GIF87a" ou "GIF89a"
  if (
    starts([0x47, 0x49, 0x46, 0x38]) &&
    (head[4] === 0x37 || head[4] === 0x39) &&
    head[5] === 0x61
  )
    return "image/gif";
  // "RIFF" + 4 bytes de tamanho + "WEBP"
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

/** Caminho absoluto de um único arquivo; aceita `~/` no início. Sem curinga, sem caminho relativo. */
export function resolveImagePath(input: string, home: string = homedir()): string {
  const raw = input.trim();
  if (raw === "" || raw.includes("\u0000"))
    throw new ImageFileError("file_path must be the absolute path of one image file.");
  if (/[*?]/.test(raw))
    throw new ImageFileError("file_path must name one file: wildcards (* or ?) are not allowed.");
  const path = raw === "~" ? home : raw.startsWith("~/") ? join(home, raw.slice(2)) : raw;
  if (!isAbsolute(path))
    throw new ImageFileError("file_path must be absolute (start with / or ~/).");
  return path;
}

/**
 * Lê UM arquivo de imagem com segurança. Abre o arquivo uma vez e confere pelo próprio descritor aberto (sem corrida
 * entre checar e ler): precisa ser arquivo comum (nada de pasta, FIFO, dispositivo ou soquete), com até 10 MB, e os
 * primeiros bytes precisam ser de jpg, png, webp ou gif. Um link simbólico no último trecho do caminho é recusado.
 */
export async function readImageFile(
  filePath: string,
  home: string = homedir(),
): Promise<ImageFile> {
  const path = resolveImagePath(filePath, home);
  const max = IMAGE_LIMITS.maxBytes;
  let handle;
  try {
    // O_NONBLOCK: abrir uma FIFO sem escritor não trava o conector. O_NOFOLLOW: o link simbólico final não é seguido.
    handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ELOOP" || code === "EMLINK")
      throw new ImageFileError(
        "file_path is a symbolic link; give the path of the image file itself.",
      );
    if (code === "ENOENT" || code === "ENOTDIR")
      throw new ImageFileError("File not found. Check the path with the creator.");
    if (code === "EACCES" || code === "EPERM")
      throw new ImageFileError("The connector is not allowed to read that file.");
    throw new ImageFileError("Could not open the file.");
  }
  try {
    const info = await handle.stat();
    if (!info.isFile())
      throw new ImageFileError(
        "file_path must be a regular image file (not a folder or special file).",
      );
    if (info.size === 0) throw new ImageFileError("The file is empty.");
    if (info.size > max)
      throw new ImageFileError(`The image is larger than the ${max / 1_048_576} MB limit.`);
    // Lê no máximo 10 MB + 1 byte: se o arquivo cresceu depois do stat, ainda assim para.
    const buffer = Buffer.alloc(max + 1);
    let total = 0;
    while (total < buffer.length) {
      const { bytesRead } = await handle.read(buffer, total, buffer.length - total, total);
      if (bytesRead === 0) break;
      total += bytesRead;
    }
    if (total > max)
      throw new ImageFileError(`The image is larger than the ${max / 1_048_576} MB limit.`);
    const bytes = Buffer.from(buffer.subarray(0, total));
    const mimeType = detectImageType(bytes);
    if (!mimeType)
      throw new ImageFileError(
        "The file is not a supported image. Only jpg, png, webp and gif files are accepted (checked by content, not by name).",
      );
    const name = cleanImageName(basename(path)).trim();
    return { bytes, mimeType, name: name || "image" };
  } finally {
    await handle.close();
  }
}

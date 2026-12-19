/**
 * Log só em stderr (stdout é o canal do protocolo MCP). O token pessoal nunca entra em log: o logger troca o valor
 * exato do token e qualquer cabeçalho `Authorization` por `[redacted]` antes de escrever.
 */
export type Logger = {
  info(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
};

export function redactSecrets(input: string, secrets: readonly string[]): string {
  let out = input;
  for (const secret of secrets) {
    if (secret.length >= 8) out = out.split(secret).join("[redacted]");
  }
  return out.replace(/(bearer\s+)[^\s"',}]+/gi, "$1[redacted]");
}

export function createLogger(
  secrets: readonly string[],
  write: (line: string) => void = (line) => process.stderr.write(line),
): Logger {
  const emit = (level: string, message: string, fields?: Record<string, unknown>) => {
    let line: string;
    try {
      line = JSON.stringify({ level, message, ...fields });
    } catch {
      line = JSON.stringify({ level, message });
    }
    write(`${redactSecrets(line, secrets)}\n`);
  };
  return {
    info: (message, fields) => emit("info", message, fields),
    error: (message, fields) => emit("error", message, fields),
  };
}

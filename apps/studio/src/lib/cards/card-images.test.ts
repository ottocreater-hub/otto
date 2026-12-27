import { describe, expect, it } from "vitest";
import { failureFromStorage, IMAGE_QUOTA_LABEL } from "./card-images";

describe("failureFromStorage", () => {
  it("recusa do banco vira o aviso certo, sem tentar de novo", () => {
    expect(failureFromStorage("403", "image_limit_reached")).toEqual({
      key: "errFull",
      retryable: false,
    });
    expect(failureFromStorage("403", "storage_quota_reached")).toEqual({
      key: "errQuota",
      retryable: false,
    });
    expect(IMAGE_QUOTA_LABEL).toBe("500 MB");
  });

  it("tamanho, tipo e rede continuam como antes", () => {
    expect(failureFromStorage(413, "Payload too large").key).toBe("errSize");
    expect(failureFromStorage(415, "mime type not supported").key).toBe("errType");
    expect(failureFromStorage(500, "database error")).toEqual({
      key: "errNetwork",
      retryable: true,
    });
  });
});

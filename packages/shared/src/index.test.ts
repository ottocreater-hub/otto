import { describe, expect, it } from "vitest";
import { PRODUCT_NAME } from "./index";

describe("@dino/shared", () => {
  it("expõe o nome do produto", () => {
    expect(PRODUCT_NAME).toBe("Dino");
  });
});

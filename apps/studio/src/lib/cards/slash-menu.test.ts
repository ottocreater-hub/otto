import { describe, expect, it } from "vitest";
import { placeSlashMenu } from "./slash-menu";

const area = { areaTop: 0, areaBottom: 800 };

describe("placeSlashMenu", () => {
  it("abre abaixo do cursor quando cabe", () => {
    expect(placeSlashMenu({ ...area, caretTop: 100, caretBottom: 120 })).toEqual({
      above: false,
      maxHeight: 256,
    });
  });

  it("abre acima quando o cursor está no pé da tela", () => {
    expect(placeSlashMenu({ ...area, caretTop: 740, caretBottom: 760 })).toEqual({
      above: true,
      maxHeight: 256,
    });
  });

  it("encolhe para não passar da área visível", () => {
    const short = { areaTop: 100, areaBottom: 400 };
    expect(placeSlashMenu({ ...short, caretTop: 200, caretBottom: 220 })).toEqual({
      above: false,
      maxHeight: 168,
    });
    expect(placeSlashMenu({ ...short, caretTop: 300, caretBottom: 320 })).toEqual({
      above: true,
      maxHeight: 188,
    });
  });
});

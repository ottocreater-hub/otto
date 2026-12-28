import { describe, expect, it } from "vitest";
import { metricFromParam, metricParam } from "./metric";

describe("métrica no endereço", () => {
  it("vai e volta", () => {
    expect(metricParam("result_saves")).toBe("saves");
    expect(metricFromParam("followers")).toBe("result_followers");
  });
  it("sem valor ou com lixo, começa em visualizações", () => {
    expect(metricFromParam(null)).toBe("result_views");
    expect(metricFromParam("result_likes")).toBe("result_views");
    expect(metricFromParam("toString")).toBe("result_views");
  });
});

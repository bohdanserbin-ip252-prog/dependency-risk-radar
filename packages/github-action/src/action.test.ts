import { describe, expect, it } from "vitest";
import { buildActionSummary, createAnnotations } from "./index";

describe("GitHub Action helpers", () => {
  it("builds a compact PR summary and annotations from a scan report", () => {
    const report = {
      repository: { score: 68, status: "fail" },
      policy: {
        status: "fail",
        violations: [
          {
            id: "policy:vulnerability:GHSA-fast-json-x",
            severity: "critical",
            title: "Critical vulnerabilities are not allowed",
            packageName: "fast-json-x"
          }
        ]
      },
      scores: [
        {
          packageId: "pkg:npm/fast-json-x@1.2.0",
          score: 95,
          findings: [
            {
              id: "GHSA-fast-json-x",
              severity: "critical",
              title: "Critical prototype pollution",
              explanation: "Fixed in 1.2.3"
            }
          ]
        }
      ]
    } as never;

    expect(buildActionSummary(report)).toContain("Dependency Risk Radar: 68/100 risk");
    expect(createAnnotations(report)).toEqual([
      expect.objectContaining({
        level: "error",
        title: "Critical prototype pollution"
      })
    ]);
  });
});

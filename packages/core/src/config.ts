import { readFile } from "node:fs/promises";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { z } from "zod";
import type { DependencyRiskConfig, ReportFormat, Severity } from "./types.js";

const severitySchema = z.enum(["info", "low", "medium", "high", "critical"]);
const formatSchema = z.enum(["table", "json", "markdown", "sarif", "cyclonedx"]);

const configSchema = z
  .object({
    version: z.literal(1).default(1),
    ecosystems: z
      .object({
        npm: z.boolean().default(true),
        python: z.boolean().default(true)
      })
      .default({ npm: true, python: true }),
    scan: z
      .object({
        include: z.array(z.string()).default(["."]),
        exclude: z.array(z.string()).default(["node_modules", ".venv", "dist", "build", ".git"])
      })
      .default({ include: ["."], exclude: ["node_modules", ".venv", "dist", "build", ".git"] }),
    risk: z
      .object({
        maxRepositoryScore: z.number().min(0).max(100).default(70),
        maxDependencyScore: z.number().min(0).max(100).default(85),
        weights: z
          .object({
            vulnerability: z.number().min(0).default(0.4),
            maintenance: z.number().min(0).default(0.2),
            license: z.number().min(0).default(0.15),
            integrity: z.number().min(0).default(0.15),
            popularity: z.number().min(0).default(0.1)
          })
          .default({
            vulnerability: 0.4,
            maintenance: 0.2,
            license: 0.15,
            integrity: 0.15,
            popularity: 0.1
          })
      })
      .default({
        maxRepositoryScore: 70,
        maxDependencyScore: 85,
        weights: {
          vulnerability: 0.4,
          maintenance: 0.2,
          license: 0.15,
          integrity: 0.15,
          popularity: 0.1
        }
      }),
    vulnerabilities: z
      .object({
        failOn: z.array(severitySchema).default(["critical", "high"]),
        warnOn: z.array(severitySchema).default(["medium"]),
        ignore: z
          .array(
            z.object({
              id: z.string(),
              package: z.string(),
              reason: z.string(),
              expires: z.string()
            })
          )
          .default([])
      })
      .default({ failOn: ["critical", "high"], warnOn: ["medium"], ignore: [] }),
    licenses: z
      .object({
        allow: z.array(z.string()).default(["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC"]),
        deny: z.array(z.string()).default(["AGPL-3.0", "GPL-3.0", "Unknown"])
      })
      .default({
        allow: ["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC"],
        deny: ["AGPL-3.0", "GPL-3.0", "Unknown"]
      }),
    maintenance: z
      .object({
        warnIfNoReleaseDays: z.number().min(0).default(365),
        failIfNoReleaseDays: z.number().min(0).default(1095),
        warnIfArchived: z.boolean().default(true)
      })
      .default({ warnIfNoReleaseDays: 365, failIfNoReleaseDays: 1095, warnIfArchived: true }),
    scripts: z
      .object({
        warnOnInstallScripts: z.boolean().default(true),
        failOnInstallScripts: z.boolean().default(false)
      })
      .default({ warnOnInstallScripts: true, failOnInstallScripts: false }),
    report: z
      .object({
        formats: z.array(formatSchema).default(["markdown", "json"]),
        outputDir: z.string().default("dep-risk-reports")
      })
      .default({ formats: ["markdown", "json"], outputDir: "dep-risk-reports" }),
    github: z
      .object({
        commentPr: z.boolean().default(true),
        annotate: z.boolean().default(true),
        collapsePassingReport: z.boolean().default(true)
      })
      .default({ commentPr: true, annotate: true, collapsePassingReport: true })
  });

export function loadConfig(input?: string | Partial<DependencyRiskConfig>): DependencyRiskConfig {
  const raw = typeof input === "string" ? parseYaml(input) : input;
  return configSchema.parse(raw ?? {}) as DependencyRiskConfig;
}

export async function loadConfigFile(configPath: string): Promise<DependencyRiskConfig> {
  return loadConfig(await readFile(configPath, "utf8"));
}

export function defaultConfigYaml(): string {
  const config = loadConfig();
  return stringifyYaml(config);
}

export function parseReportFormats(value: string | undefined, fallback: ReportFormat[]): ReportFormat[] {
  if (!value) return fallback;
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean) as ReportFormat[];
}

export function parseSeverities(value: string[]): Severity[] {
  return value.filter((item): item is Severity =>
    ["info", "low", "medium", "high", "critical"].includes(item)
  );
}

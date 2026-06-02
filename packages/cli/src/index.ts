#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { promisify } from "node:util";
import { pipeline } from "node:stream";
import { Command } from "commander";
import {
  defaultConfigYaml,
  loadConfigFile,
  parseReportFormats,
  renderReport,
  scanProject,
  type Ecosystem,
  type ReportFormat,
  type ScanReport
} from "@dependency-risk-radar/core";

const pipelineAsync = promisify(pipeline);

type ScanCommandOptions = {
  config?: string;
  format?: string;
  output?: string;
  ecosystem?: string;
  failOnPolicy?: boolean;
  offline?: boolean;
  cacheDir?: string;
};

export function buildProgram(): Command {
  const program = new Command();
  program
    .name("dep-risk")
    .description("Explainable dependency supply-chain risk scanner.")
    .version("0.1.0");

  program
    .command("init")
    .argument("[path]", "Project path", ".")
    .description("Create dep-risk.config.yaml")
    .action(async (targetPath: string) => {
      const configPath = path.join(path.resolve(targetPath), "dep-risk.config.yaml");
      await mkdir(path.dirname(configPath), { recursive: true });
      await writeFile(configPath, defaultConfigYaml(), { encoding: "utf8", flag: "wx" }).catch(async (error) => {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        const existing = await readFile(configPath, "utf8");
        if (!existing.includes("version: 1")) throw error;
      });
      console.log(`Created ${configPath}`);
    });

  program
    .command("scan")
    .argument("[path]", "Project path", ".")
    .option("--config <path>", "Path to config file")
    .option("--format <formats>", "table,json,markdown,sarif,cyclonedx", "table")
    .option("--output <path>", "Write report to a file")
    .option("--ecosystem <ecosystems>", "Comma-separated ecosystems: npm,python")
    .option("--fail-on-policy", "Exit 1 when policy fails", false)
    .option("--offline", "Use local metadata/cache only", false)
    .option("--cache-dir <path>", "Metadata cache directory")
    .description("Scan dependency manifests and lockfiles")
    .action(async (targetPath: string, options: ScanCommandOptions) => {
      const report = await runScan(targetPath, options);
      await emitReports(report, parseReportFormats(options.format, ["table"]), options.output);
      if (options.failOnPolicy && report.policy.status === "fail") process.exitCode = 1;
    });

  program
    .command("diff")
    .requiredOption("--base <ref>", "Base git ref")
    .requiredOption("--head <ref>", "Head git ref")
    .option("--format <formats>", "table,json,markdown", "markdown")
    .option("--config <path>", "Path to config file")
    .option("--offline", "Use local metadata/cache only", false)
    .description("Compare dependency risk between two git refs")
    .action(async (options: ScanCommandOptions & { base: string; head: string }) => {
      const diff = await runDiff(options.base, options.head, options);
      await emitDiff(diff, parseReportFormats(options.format, ["markdown"]), options.output);
    });

  program
    .command("explain")
    .argument("<package-name>", "Package name to explain")
    .argument("[path]", "Project path", ".")
    .option("--config <path>", "Path to config file")
    .option("--offline", "Use local metadata/cache only", false)
    .description("Explain why a dependency received its score")
    .action(async (packageName: string, targetPath: string, options: ScanCommandOptions) => {
      const report = await runScan(targetPath, options);
      const score = report.scores.find((item) => item.packageName === packageName.toLowerCase());
      if (!score) {
        console.error(`No dependency named ${packageName} was found.`);
        process.exitCode = 1;
        return;
      }
      console.log(`${score.packageName}: ${score.score}/100 (${score.confidence} confidence)`);
      for (const finding of score.findings) {
        console.log(`- ${finding.severity.toUpperCase()} ${finding.title}: ${finding.explanation}`);
        if (finding.recommendation) console.log(`  Recommendation: ${finding.recommendation}`);
      }
    });

  const policy = program.command("policy").description("Policy commands");
  policy
    .command("check")
    .argument("[path]", "Project path", ".")
    .option("--config <path>", "Path to config file")
    .option("--offline", "Use local metadata/cache only", false)
    .description("Evaluate policy only")
    .action(async (targetPath: string, options: ScanCommandOptions) => {
      const report = await runScan(targetPath, options);
      console.log(renderPolicy(report));
      if (report.policy.status === "fail") process.exitCode = 1;
    });

  program
    .command("sbom")
    .argument("[path]", "Project path", ".")
    .option("--config <path>", "Path to config file")
    .option("--output <path>", "Write SBOM to a file")
    .option("--offline", "Use local metadata/cache only", false)
    .description("Write CycloneDX SBOM")
    .action(async (targetPath: string, options: ScanCommandOptions) => {
      const report = await runScan(targetPath, options);
      await emitReports(report, ["cyclonedx"], options.output);
    });

  return program;
}

export async function main(argv = process.argv): Promise<void> {
  const program = buildProgram();
  await program.parseAsync(argv);
}

async function runScan(targetPath: string, options: ScanCommandOptions): Promise<ScanReport> {
  const configPath = options.config ? path.resolve(options.config) : undefined;
  const config = configPath ? await loadConfigFile(configPath) : undefined;
  return scanProject({
    rootPath: path.resolve(targetPath),
    ...(config ? { config } : {}),
    ...(configPath ? { configPath } : {}),
    offline: Boolean(options.offline),
    ...(options.cacheDir ? { cacheDir: path.resolve(options.cacheDir) } : {}),
    ecosystems: parseEcosystems(options.ecosystem)
  });
}

async function emitReports(report: ScanReport, formats: ReportFormat[], outputPath?: string): Promise<void> {
  if (outputPath) {
    if (formats.length === 1) {
      await mkdir(path.dirname(path.resolve(outputPath)), { recursive: true });
      await writeFile(outputPath, renderReport(report, formats[0] ?? "json"), "utf8");
      return;
    }
    await mkdir(outputPath, { recursive: true });
    await Promise.all(
      formats.map((format) =>
        writeFile(path.join(outputPath, `dep-risk-report.${extensionFor(format)}`), renderReport(report, format), "utf8")
      )
    );
    return;
  }

  process.stdout.write(renderReport(report, formats[0] ?? "table"));
}

function parseEcosystems(value: string | undefined): Ecosystem[] | undefined {
  if (!value) return undefined;
  return value.split(",").flatMap((item) => {
    const normalized = item.trim().toLowerCase();
    if (normalized === "python" || normalized === "pypi") return ["pypi" as const];
    if (normalized === "npm") return ["npm" as const];
    return [];
  });
}

function extensionFor(format: ReportFormat): string {
  return format === "cyclonedx" || format === "sarif" || format === "json" ? "json" : format === "markdown" ? "md" : "txt";
}

function renderPolicy(report: ScanReport): string {
  if (report.policy.violations.length === 0) return "Policy status: PASS\n";
  return [
    "Policy status: FAIL",
    ...report.policy.violations.map(
      (violation) => `- ${violation.severity.toUpperCase()} ${violation.title}${violation.packageName ? ` (${violation.packageName})` : ""}`
    )
  ].join("\n");
}

type DiffEntry = {
  packageName: string;
  ecosystem: string;
  baseVersion?: string | undefined;
  headVersion?: string | undefined;
  baseScore?: number | undefined;
  headScore?: number | undefined;
};

type RiskDiff = {
  base: string;
  head: string;
  repositoryScoreDelta: number;
  baseRepositoryScore: number;
  headRepositoryScore: number;
  added: DiffEntry[];
  removed: DiffEntry[];
  changed: DiffEntry[];
};

async function runDiff(base: string, head: string, options: ScanCommandOptions): Promise<RiskDiff> {
  const [baseReport, headReport] = await Promise.all([
    scanGitRef(base, options),
    scanGitRef(head, options)
  ]);
  const baseMap = dependencyMap(baseReport);
  const headMap = dependencyMap(headReport);
  const added: DiffEntry[] = [];
  const removed: DiffEntry[] = [];
  const changed: DiffEntry[] = [];

  for (const [key, headEntry] of headMap) {
    const baseEntry = baseMap.get(key);
    if (!baseEntry) {
      added.push(headEntry);
      continue;
    }
    if (baseEntry.headVersion !== headEntry.headVersion || baseEntry.headScore !== headEntry.headScore) {
      changed.push({
        ...headEntry,
        baseVersion: baseEntry.headVersion,
        baseScore: baseEntry.headScore
      });
    }
  }
  for (const [key, baseEntry] of baseMap) {
    if (!headMap.has(key)) {
      removed.push({
        ...baseEntry,
        baseVersion: baseEntry.headVersion,
        baseScore: baseEntry.headScore,
        headVersion: undefined,
        headScore: undefined
      });
    }
  }

  return {
    base,
    head,
    repositoryScoreDelta: headReport.repository.score - baseReport.repository.score,
    baseRepositoryScore: baseReport.repository.score,
    headRepositoryScore: headReport.repository.score,
    added,
    removed,
    changed
  };
}

async function scanGitRef(ref: string, options: ScanCommandOptions): Promise<ScanReport> {
  const tempDir = await mkdtemp(path.join(tmpdir(), `dep-risk-${sanitizeRef(ref)}-`));
  try {
    await extractGitRef(ref, tempDir);
    return runScan(tempDir, options);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function extractGitRef(ref: string, outputDir: string): Promise<void> {
  const git = spawn("git", ["archive", "--format=tar", ref], { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
  const tar = spawn("tar", ["-x", "-C", outputDir], { stdio: ["pipe", "ignore", "pipe"] });
  let gitError = "";
  let tarError = "";
  git.stderr.on("data", (chunk: Buffer) => {
    gitError += chunk.toString();
  });
  tar.stderr.on("data", (chunk: Buffer) => {
    tarError += chunk.toString();
  });
  await pipelineAsync(git.stdout, tar.stdin);
  const [gitCode, tarCode] = await Promise.all([waitFor(git), waitFor(tar)]);
  if (gitCode !== 0 || tarCode !== 0) {
    throw new Error(`Unable to extract git ref: ${ref}\n${gitError}${tarError}`.trim());
  }
}

function waitFor(child: ReturnType<typeof spawn>): Promise<number | null> {
  return new Promise((resolve) => child.on("close", resolve));
}

function dependencyMap(report: ScanReport): Map<string, DiffEntry> {
  const scores = new Map(report.scores.map((score) => [score.packageId, score]));
  return new Map(
    report.dependencies.map((node) => {
      const key = `${node.package.ecosystem}:${node.package.name}`;
      return [
        key,
        {
          packageName: node.package.name,
          ecosystem: node.package.ecosystem,
          headVersion: node.package.version,
          headScore: scores.get(node.id)?.score ?? 0
        }
      ];
    })
  );
}

async function emitDiff(diff: RiskDiff, formats: ReportFormat[], outputPath?: string): Promise<void> {
  const rendered = formats[0] === "json" ? `${JSON.stringify(diff, null, 2)}\n` : renderDiffMarkdown(diff);
  if (outputPath) {
    await mkdir(path.dirname(path.resolve(outputPath)), { recursive: true });
    await writeFile(outputPath, rendered, "utf8");
    return;
  }
  process.stdout.write(rendered);
}

function renderDiffMarkdown(diff: RiskDiff): string {
  const lines = [
    "# Dependency Risk Radar Diff",
    "",
    `Base: \`${diff.base}\` (${diff.baseRepositoryScore}/100)`,
    `Head: \`${diff.head}\` (${diff.headRepositoryScore}/100)`,
    `Delta: ${diff.repositoryScoreDelta >= 0 ? "+" : ""}${diff.repositoryScoreDelta}`,
    ""
  ];
  appendDiffSection(lines, "Added", diff.added);
  appendDiffSection(lines, "Changed", diff.changed);
  appendDiffSection(lines, "Removed", diff.removed);
  return `${lines.join("\n")}\n`;
}

function appendDiffSection(lines: string[], title: string, entries: DiffEntry[]): void {
  lines.push(`## ${title}`, "");
  if (entries.length === 0) {
    lines.push("None.", "");
    return;
  }
  for (const entry of entries) {
    const version = entry.baseVersion
      ? `${entry.baseVersion} -> ${entry.headVersion ?? "removed"}`
      : entry.headVersion ?? entry.baseVersion ?? "unknown";
    const score = entry.baseScore !== undefined
      ? `${entry.baseScore} -> ${entry.headScore ?? "removed"}`
      : String(entry.headScore ?? entry.baseScore ?? 0);
    lines.push(`- ${entry.packageName} (${entry.ecosystem}) ${version}; risk ${score}`);
  }
  lines.push("");
}

function sanitizeRef(ref: string): string {
  return ref.replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 40);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

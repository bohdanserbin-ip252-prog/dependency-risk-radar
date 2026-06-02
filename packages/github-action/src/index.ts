import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as core from "@actions/core";
import * as github from "@actions/github";
import {
  parseReportFormats,
  renderReport,
  scanProject,
  type ReportFormat,
  type RiskFinding,
  type ScanReport
} from "@dependency-risk-radar/core";

export type ActionAnnotation = {
  level: "notice" | "warning" | "error";
  title: string;
  message: string;
};

export function buildActionSummary(report: ScanReport): string {
  const lines = [
    `Dependency Risk Radar: ${report.repository.score}/100 risk`,
    "",
    `Policy status: ${report.policy.status.toUpperCase()}`
  ];
  const topScores = [...report.scores].sort((a, b) => b.score - a.score).slice(0, 5);
  if (topScores.length > 0) {
    lines.push("", "New high-risk dependencies:");
    for (const score of topScores) {
      const finding = score.findings[0];
      lines.push(`- ${score.packageName}: ${finding?.title ?? "No finding"} (${score.score}/100)`);
    }
  }
  if (report.policy.violations.length > 0) {
    lines.push("", "Policy failed:");
    for (const violation of report.policy.violations) {
      lines.push(`- ${violation.title}${violation.packageName ? ` (${violation.packageName})` : ""}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

export function createAnnotations(report: ScanReport): ActionAnnotation[] {
  return report.scores
    .flatMap((score) => score.findings.map((finding) => annotationForFinding(finding)))
    .slice(0, 50);
}

export async function runAction(): Promise<void> {
  const workspace = process.env.GITHUB_WORKSPACE ?? process.cwd();
  const configPath = core.getInput("config") || "dep-risk.config.yaml";
  const formats = parseReportFormats(core.getInput("format") || "markdown,json", ["markdown", "json"]);
  const failOnPolicy = core.getBooleanInput("fail-on-policy");
  const commentPr = core.getBooleanInput("comment-pr");
  const token = core.getInput("token");

  const report = await scanProject({
    rootPath: workspace,
    configPath: path.join(workspace, configPath),
    offline: false
  });
  const reportDir = path.join(workspace, "dep-risk-reports");
  await mkdir(reportDir, { recursive: true });

  for (const format of formats) {
    await writeFile(
      path.join(reportDir, `dep-risk-report.${extensionFor(format)}`),
      renderReport(report, format),
      "utf8"
    );
  }

  core.setOutput("repository-risk-score", String(report.repository.score));
  core.setOutput("policy-status", report.policy.status);
  core.setOutput("report-path", reportDir);

  for (const annotation of createAnnotations(report)) {
    if (annotation.level === "error") core.error(annotation.message, { title: annotation.title });
    else if (annotation.level === "warning") core.warning(annotation.message, { title: annotation.title });
    else core.notice(annotation.message, { title: annotation.title });
  }

  if (commentPr && token && github.context.issue.number) {
    const octokit = github.getOctokit(token);
    await octokit.rest.issues.createComment({
      owner: github.context.repo.owner,
      repo: github.context.repo.repo,
      issue_number: github.context.issue.number,
      body: buildActionSummary(report)
    });
  }

  if (failOnPolicy && report.policy.status === "fail") {
    core.setFailed(`Dependency Risk Radar policy failed with repository risk ${report.repository.score}/100.`);
  }
}

function annotationForFinding(finding: RiskFinding): ActionAnnotation {
  return {
    level: finding.severity === "critical" || finding.severity === "high" ? "error" : finding.severity === "info" ? "notice" : "warning",
    title: finding.title,
    message: `${finding.packageName}: ${finding.explanation}`
  };
}

function extensionFor(format: ReportFormat): string {
  return format === "cyclonedx" || format === "sarif" || format === "json" ? "json" : format === "markdown" ? "md" : "txt";
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === path.resolve(fileURLToPath(import.meta.url))) {
  runAction().catch((error: unknown) => {
    core.setFailed(error instanceof Error ? error.message : String(error));
  });
}

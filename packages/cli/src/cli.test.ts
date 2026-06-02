import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildProgram } from "./index";

const fixturePath = path.resolve("packages/test-fixtures/npm-basic");

async function runCli(args: string[]) {
  const program = buildProgram();
  let stdout = "";
  let stderr = "";
  const originalStdoutWrite = process.stdout.write;
  const originalStderrWrite = process.stderr.write;
  const originalConsoleLog = console.log;
  const originalConsoleError = console.error;
  const originalExitCode = process.exitCode;
  process.exitCode = undefined;
  process.stdout.write = ((chunk: string | Uint8Array) => {
    stdout += chunk.toString();
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string | Uint8Array) => {
    stderr += chunk.toString();
    return true;
  }) as typeof process.stderr.write;
  console.log = (...messages: unknown[]) => {
    stdout += `${messages.join(" ")}\n`;
  };
  console.error = (...messages: unknown[]) => {
    stderr += `${messages.join(" ")}\n`;
  };

  try {
    await program.parseAsync(args, { from: "user" });
    return {
      stdout,
      stderr,
      exitCode: typeof process.exitCode === "number" ? process.exitCode : 0
    };
  } finally {
    process.stdout.write = originalStdoutWrite;
    process.stderr.write = originalStderrWrite;
    console.log = originalConsoleLog;
    console.error = originalConsoleError;
    process.exitCode = originalExitCode;
  }
}

describe("dep-risk CLI", () => {
  it("prints JSON scan output and fails when policy fails", async () => {
    await expect(
      runCli(["scan", fixturePath, "--format", "json", "--offline", "--fail-on-policy"])
    ).resolves.toMatchObject({
      exitCode: 1
    });

    const { stdout, exitCode } = await runCli(["scan", fixturePath, "--format", "json", "--offline"]);
    const report = JSON.parse(stdout);
    expect(exitCode).toBe(0);
    expect(report.policy.status).toBe("fail");
    expect(report.dependencies.length).toBeGreaterThan(0);
  });

  it("writes CycloneDX SBOM output", async () => {
    const outputDir = await mkdtemp(path.join(tmpdir(), "dep-risk-cli-"));
    const outputFile = path.join(outputDir, "sbom.json");
    try {
      await runCli(["sbom", fixturePath, "--output", outputFile, "--offline"]);
      const sbom = JSON.parse(await readFile(outputFile, "utf8"));
      expect(sbom.bomFormat).toBe("CycloneDX");
    } finally {
      await rm(outputDir, { recursive: true, force: true });
    }
  });

  it("initializes a default config file", async () => {
    const projectDir = await mkdtemp(path.join(tmpdir(), "dep-risk-init-"));
    try {
      await runCli(["init", projectDir]);
      const config = await readFile(path.join(projectDir, "dep-risk.config.yaml"), "utf8");
      expect(config).toContain("maxRepositoryScore");
    } finally {
      await rm(projectDir, { recursive: true, force: true });
    }
  });
});

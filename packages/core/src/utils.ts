import { access, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Ecosystem } from "./types.js";

export function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

export async function writeJson(filePath: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

export function buildPurl(ecosystem: Ecosystem, name: string, version: string): string {
  const encodedName = encodeURIComponent(normalizeName(name)).replace(/%2F/g, "/");
  return `pkg:${ecosystem}/${encodedName}@${version || "unknown"}`;
}

export function severityRank(severity: string): number {
  return {
    info: 0,
    low: 1,
    medium: 2,
    high: 3,
    critical: 4
  }[severity] ?? 0;
}

export function severityToSarifLevel(severity: string): "note" | "warning" | "error" {
  if (severity === "critical" || severity === "high") return "error";
  if (severity === "medium" || severity === "low") return "warning";
  return "note";
}

export function maskSecrets(input: string): string {
  return input.replace(/https?:\/\/([^/@:]+):([^/@]+)@/g, (prefix) => {
    const protocol = prefix.startsWith("https://") ? "https://" : "http://";
    return `${protocol}[redacted]@`;
  });
}

export function isPinnedRange(ecosystem: Ecosystem, range: string | undefined): boolean {
  if (!range) return false;
  const trimmed = range.trim();
  if (ecosystem === "pypi") return trimmed.startsWith("==");
  return /^\d+\.\d+\.\d+/.test(trimmed) || trimmed.startsWith("file:") || trimmed.startsWith("workspace:");
}

export async function walkFiles(rootPath: string, excludedNames: string[]): Promise<string[]> {
  const results: string[] = [];
  const excluded = new Set(excludedNames);

  async function visit(current: string): Promise<void> {
    const currentStat = await stat(current);
    if (currentStat.isDirectory()) {
      if (excluded.has(path.basename(current))) return;
      const entries = await readdir(current);
      await Promise.all(entries.map((entry) => visit(path.join(current, entry))));
      return;
    }
    results.push(current);
  }

  await visit(rootPath);
  return results;
}

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

export function toPosixPath(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

export function stableId(...parts: string[]): string {
  return parts.filter(Boolean).join(":").replace(/\s+/g, "-").toLowerCase();
}

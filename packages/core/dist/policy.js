import { severityRank } from "./utils.js";
export function evaluatePolicy(input, config, now = new Date()) {
    const violations = [];
    const warnings = [];
    const ignored = (finding) => config.vulnerabilities.ignore.some((rule) => {
        if (rule.id !== finding.id || rule.package !== finding.packageName)
            return false;
        return new Date(`${rule.expires}T23:59:59Z`).getTime() >= now.getTime();
    });
    for (const score of input.scores) {
        if (score.score > config.risk.maxDependencyScore) {
            violations.push({
                id: `policy:dependency-score:${score.packageName}`,
                severity: "high",
                title: "Dependency risk score exceeds policy",
                explanation: `${score.packageName} scored ${score.score}/100, above ${config.risk.maxDependencyScore}.`,
                packageName: score.packageName
            });
        }
        for (const finding of score.findings) {
            if (finding.category === "vulnerability" && !ignored(finding)) {
                pushSeverityPolicy(finding, config.vulnerabilities.failOn, config.vulnerabilities.warnOn, violations, warnings);
            }
            if (finding.category === "license") {
                const license = String(finding.evidence.license ?? "Unknown");
                if (config.licenses.deny.includes(license)) {
                    violations.push({
                        id: `policy:license:${license}`,
                        severity: "high",
                        title: "License is denied by policy",
                        explanation: `${finding.packageName} has denied license ${license}.`,
                        packageName: finding.packageName,
                        findingId: finding.id
                    });
                }
            }
            if (finding.id === "integrity:install-script") {
                const target = config.scripts.failOnInstallScripts ? violations : warnings;
                if (config.scripts.failOnInstallScripts || config.scripts.warnOnInstallScripts) {
                    target.push({
                        id: "policy:install-script",
                        severity: config.scripts.failOnInstallScripts ? "high" : "medium",
                        title: "Install scripts require review",
                        explanation: finding.explanation,
                        packageName: finding.packageName,
                        findingId: finding.id
                    });
                }
            }
        }
    }
    if (input.repository && input.repository.score > config.risk.maxRepositoryScore) {
        violations.push({
            id: "policy:repository-score",
            severity: "high",
            title: "Repository risk score exceeds policy",
            explanation: `Repository scored ${input.repository.score}/100, above ${config.risk.maxRepositoryScore}.`
        });
    }
    return {
        status: violations.length > 0 ? "fail" : "pass",
        violations: dedupeViolations(violations),
        warnings: dedupeViolations(warnings)
    };
}
function pushSeverityPolicy(finding, failOn, warnOn, violations, warnings) {
    if (failOn.some((severity) => severityRank(finding.severity) >= severityRank(severity))) {
        violations.push({
            id: `policy:vulnerability:${finding.id}`,
            severity: finding.severity,
            title: "Vulnerability severity is not allowed",
            explanation: finding.explanation,
            packageName: finding.packageName,
            findingId: finding.id
        });
        return;
    }
    if (warnOn.some((severity) => severityRank(finding.severity) >= severityRank(severity))) {
        warnings.push({
            id: `policy:vulnerability:${finding.id}`,
            severity: finding.severity,
            title: "Vulnerability severity should be reviewed",
            explanation: finding.explanation,
            packageName: finding.packageName,
            findingId: finding.id
        });
    }
}
function dedupeViolations(items) {
    const seen = new Set();
    return items.filter((item) => {
        const key = `${item.id}:${item.packageName ?? ""}`;
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    });
}
//# sourceMappingURL=policy.js.map
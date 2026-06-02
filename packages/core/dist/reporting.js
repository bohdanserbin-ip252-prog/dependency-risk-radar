import { maskSecrets, severityToSarifLevel } from "./utils.js";
export function renderReport(report, format) {
    switch (format) {
        case "json":
            return `${JSON.stringify(sanitizeReport(report), null, 2)}\n`;
        case "markdown":
            return renderMarkdown(report);
        case "sarif":
            return `${JSON.stringify(renderSarif(report), null, 2)}\n`;
        case "cyclonedx":
            return `${JSON.stringify(renderCycloneDx(report), null, 2)}\n`;
        case "table":
        default:
            return renderTable(report);
    }
}
export function renderMarkdown(report) {
    const topScores = topRiskyScores(report);
    const lines = [
        "# Dependency Risk Radar",
        "",
        `Repository risk: **${report.repository.score}/100**`,
        `Status: **${report.policy.status.toUpperCase()}**`,
        "",
        "## Top Findings",
        ""
    ];
    if (topScores.length === 0) {
        lines.push("No dependency risk findings.");
    }
    else {
        for (const score of topScores) {
            const finding = score.findings[0];
            lines.push(`- **${score.packageName}** (${score.score}/100): ${finding?.severity.toUpperCase() ?? "INFO"} - ${finding?.title ?? "No finding"}`);
        }
    }
    lines.push("", "## Policy", "");
    if (report.policy.violations.length === 0) {
        lines.push("- PASS: no policy violations.");
    }
    else {
        for (const violation of report.policy.violations) {
            lines.push(`- FAIL: ${violation.title}${violation.packageName ? ` (${violation.packageName})` : ""}`);
        }
    }
    return `${lines.join("\n")}\n`;
}
export function renderTable(report) {
    const lines = [
        "Dependency Risk Radar",
        `Repository risk: ${report.repository.score}/100  Status: ${report.policy.status.toUpperCase()}`,
        "",
        "Top findings:"
    ];
    const topScores = topRiskyScores(report);
    if (topScores.length === 0)
        lines.push("No dependency risk findings.");
    topScores.forEach((score, index) => {
        const finding = score.findings[0];
        lines.push(`${index + 1}. ${score.packageName.padEnd(24)} ${(finding?.severity ?? "info").toUpperCase().padEnd(8)} ${finding?.title ?? "No finding"}`);
    });
    lines.push("", "Policy:");
    if (report.policy.violations.length === 0) {
        lines.push("PASS No policy violations");
    }
    else {
        for (const violation of report.policy.violations) {
            lines.push(`FAIL ${violation.title}${violation.packageName ? ` (${violation.packageName})` : ""}`);
        }
    }
    return `${lines.join("\n")}\n`;
}
export function renderSarif(report) {
    const findings = report.scores.flatMap((score) => score.findings);
    const rules = new Map();
    for (const finding of findings)
        rules.set(finding.id, finding);
    return {
        version: "2.1.0",
        $schema: "https://json.schemastore.org/sarif-2.1.0.json",
        runs: [
            {
                tool: {
                    driver: {
                        name: "Dependency Risk Radar",
                        informationUri: "https://dependency-risk-radar.dev",
                        rules: [...rules.values()].map((finding) => ({
                            id: finding.id,
                            name: finding.title,
                            shortDescription: { text: finding.title },
                            fullDescription: { text: finding.explanation },
                            properties: {
                                category: finding.category,
                                severity: finding.severity,
                                scoreImpact: finding.scoreImpact
                            }
                        }))
                    }
                },
                results: findings.map((finding) => ({
                    ruleId: finding.id,
                    level: severityToSarifLevel(finding.severity),
                    message: { text: `${finding.packageName}: ${finding.explanation}` },
                    locations: [
                        {
                            physicalLocation: {
                                artifactLocation: {
                                    uri: report.dependencies.find((node) => node.id === finding.packageId)?.manifestPath ?? report.rootPath
                                }
                            }
                        }
                    ],
                    properties: {
                        packageId: finding.packageId,
                        recommendation: finding.recommendation
                    }
                }))
            }
        ]
    };
}
export function renderCycloneDx(report) {
    return {
        bomFormat: "CycloneDX",
        specVersion: "1.5",
        version: 1,
        metadata: {
            timestamp: report.generatedAt,
            tools: [
                {
                    vendor: "Dependency Risk Radar",
                    name: "dep-risk",
                    version: "0.1.0"
                }
            ]
        },
        components: report.dependencies.map((node) => {
            const score = report.scores.find((item) => item.packageId === node.id);
            return {
                type: "library",
                "bom-ref": node.id,
                name: node.package.name,
                version: node.package.version,
                purl: node.package.purl,
                scope: node.dev ? "optional" : "required",
                properties: [
                    { name: "dep-risk:score", value: String(score?.score ?? 0) },
                    { name: "dep-risk:direct", value: String(node.direct) },
                    { name: "dep-risk:ecosystem", value: node.package.ecosystem }
                ]
            };
        }),
        vulnerabilities: report.scores
            .flatMap((score) => score.findings)
            .filter((finding) => finding.category === "vulnerability")
            .map((finding) => ({
            id: finding.id,
            source: { name: "Dependency Risk Radar" },
            ratings: [{ severity: finding.severity }],
            affects: [{ ref: finding.packageId }],
            recommendation: finding.recommendation
        }))
    };
}
function topRiskyScores(report) {
    return [...report.scores]
        .filter((score) => score.findings.length > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);
}
function sanitizeReport(report) {
    return {
        ...report,
        dependencies: report.dependencies.map((node) => ({
            ...node,
            manifestPath: maskSecrets(node.manifestPath),
            ...(node.lockfilePath ? { lockfilePath: maskSecrets(node.lockfilePath) } : {})
        })),
        scores: report.scores.map((score) => ({
            ...score,
            findings: score.findings.map((finding) => ({
                ...finding,
                explanation: maskSecrets(finding.explanation),
                evidence: Object.fromEntries(Object.entries(finding.evidence).map(([key, value]) => [
                    key,
                    typeof value === "string" ? maskSecrets(value) : value
                ]))
            }))
        }))
    };
}
//# sourceMappingURL=reporting.js.map
import { clamp, isPinnedRange } from "./utils.js";
const severityImpact = {
    info: 5,
    low: 20,
    medium: 45,
    high: 75,
    critical: 95
};
export function scoreDependencies(nodes, metadataByPackageId, config) {
    return nodes.map((node) => {
        const metadata = metadataByPackageId.get(node.id) ?? {};
        const enrichedNode = {
            ...node,
            installScripts: [...new Set([...node.installScripts, ...(metadata.installScripts ?? [])])],
            privatePackage: Boolean(node.privatePackage || metadata.private)
        };
        const findings = buildFindings(enrichedNode, metadata, config);
        return {
            packageId: node.id,
            packageName: node.package.name,
            score: calculateDependencyScore(findings, config.risk.weights),
            findings,
            confidence: metadataByPackageId.has(node.id) ? "high" : node.lockfilePath ? "medium" : "low"
        };
    });
}
export function calculateRepositoryRisk(scores, policyFailed) {
    const directScores = scores;
    const maxDirectDependencyScore = Math.max(0, ...directScores.map((score) => score.score));
    const averageDirectDependencyScore = directScores.length
        ? Math.round(directScores.reduce((sum, score) => sum + score.score, 0) / directScores.length)
        : 0;
    const allFindings = scores.flatMap((score) => score.findings);
    const policyPenalty = policyFailed ? 100 : 0;
    const score = clamp(Math.max(maxDirectDependencyScore * 0.45, averageDirectDependencyScore * 0.3, policyPenalty * 0.25));
    return {
        score,
        status: policyFailed ? "fail" : "pass",
        maxDirectDependencyScore,
        averageDirectDependencyScore,
        criticalFindings: allFindings.filter((finding) => finding.severity === "critical").length,
        highFindings: allFindings.filter((finding) => finding.severity === "high").length
    };
}
function buildFindings(node, metadata, config) {
    const findings = [];
    for (const advisory of metadata.advisories ?? []) {
        findings.push({
            id: advisory.id,
            packageId: node.id,
            packageName: node.package.name,
            category: "vulnerability",
            severity: advisory.severity,
            scoreImpact: severityImpact[advisory.severity],
            title: advisory.title,
            explanation: advisory.fixedVersion
                ? `${advisory.title}; fixed in ${advisory.fixedVersion}.`
                : advisory.title,
            evidence: {
                advisoryId: advisory.id,
                url: advisory.url
            },
            recommendation: advisory.fixedVersion ? `Upgrade to ${advisory.fixedVersion}.` : "Review advisory and upgrade when a fix is available.",
            fixAvailable: Boolean(advisory.fixedVersion),
            ...(advisory.fixedVersion ? { fixedVersion: advisory.fixedVersion } : {})
        });
    }
    const license = metadata.license ?? "Unknown";
    if (!license || license === "Unknown") {
        findings.push({
            id: "license:missing",
            packageId: node.id,
            packageName: node.package.name,
            category: "license",
            severity: "medium",
            scoreImpact: 55,
            title: "Missing or unknown license",
            explanation: `${node.package.name} does not provide a recognized license in available metadata.`,
            evidence: { license },
            recommendation: "Confirm license manually or add an allowlist override only with evidence."
        });
    }
    else if (config.licenses.deny.includes(license)) {
        findings.push({
            id: `license:denied:${license}`,
            packageId: node.id,
            packageName: node.package.name,
            category: "license",
            severity: "high",
            scoreImpact: 75,
            title: `Denied license ${license}`,
            explanation: `${node.package.name} uses ${license}, which is denied by policy.`,
            evidence: { license },
            recommendation: "Replace the package or update policy only after legal approval."
        });
    }
    if (metadata.deprecated) {
        findings.push({
            id: "maintenance:deprecated",
            packageId: node.id,
            packageName: node.package.name,
            category: "maintenance",
            severity: "high",
            scoreImpact: 70,
            title: "Package is deprecated",
            explanation: typeof metadata.deprecated === "string" ? metadata.deprecated : "Package metadata marks this package as deprecated.",
            evidence: { deprecated: metadata.deprecated },
            recommendation: "Migrate to the maintained replacement recommended by the package owner."
        });
    }
    if (metadata.archived && config.maintenance.warnIfArchived) {
        findings.push({
            id: "maintenance:archived",
            packageId: node.id,
            packageName: node.package.name,
            category: "maintenance",
            severity: "high",
            scoreImpact: 70,
            title: "Repository is archived",
            explanation: "The upstream repository is archived or read-only.",
            evidence: { archived: true },
            recommendation: "Prefer an actively maintained dependency."
        });
    }
    if ((metadata.daysSinceRelease ?? 0) >= config.maintenance.failIfNoReleaseDays) {
        findings.push({
            id: "maintenance:no-release",
            packageId: node.id,
            packageName: node.package.name,
            category: "maintenance",
            severity: "high",
            scoreImpact: 70,
            title: "No recent releases",
            explanation: `No release has been observed for ${metadata.daysSinceRelease} days.`,
            evidence: { daysSinceRelease: metadata.daysSinceRelease },
            recommendation: "Check project health or replace with a maintained package."
        });
    }
    else if ((metadata.daysSinceRelease ?? 0) >= config.maintenance.warnIfNoReleaseDays) {
        findings.push({
            id: "maintenance:stale-release",
            packageId: node.id,
            packageName: node.package.name,
            category: "maintenance",
            severity: "medium",
            scoreImpact: 40,
            title: "Stale release cadence",
            explanation: `No release has been observed for ${metadata.daysSinceRelease} days.`,
            evidence: { daysSinceRelease: metadata.daysSinceRelease },
            recommendation: "Review maintainership and release history."
        });
    }
    if ((metadata.maintainers ?? 2) <= 1) {
        findings.push({
            id: "maintenance:single-maintainer",
            packageId: node.id,
            packageName: node.package.name,
            category: "maintenance",
            severity: "low",
            scoreImpact: 25,
            title: "Single-maintainer risk",
            explanation: "Available metadata indicates one or fewer maintainers.",
            evidence: { maintainers: metadata.maintainers },
            recommendation: "Prefer packages with resilient maintainer coverage for critical paths."
        });
    }
    if (!node.lockfilePath) {
        findings.push({
            id: "integrity:missing-lockfile",
            packageId: node.id,
            packageName: node.package.name,
            category: "integrity",
            severity: "medium",
            scoreImpact: 50,
            title: "Dependency is not locked",
            explanation: "The dependency was found in a manifest without a supported lockfile.",
            evidence: { manifestPath: node.manifestPath },
            recommendation: "Commit a lockfile for reproducible installs."
        });
    }
    if (!isPinnedRange(node.package.ecosystem, node.requestedRange)) {
        findings.push({
            id: node.package.ecosystem === "pypi" ? "integrity:unpinned" : "integrity:broad-range",
            packageId: node.id,
            packageName: node.package.name,
            category: "integrity",
            severity: "low",
            scoreImpact: 25,
            title: "Broad or unpinned version range",
            explanation: `${node.package.name} is requested with range ${node.requestedRange ?? "unknown"}.`,
            evidence: { requestedRange: node.requestedRange },
            recommendation: "Pin or narrow the dependency range for sensitive dependencies."
        });
    }
    if (node.installScripts.length > 0) {
        findings.push({
            id: "integrity:install-script",
            packageId: node.id,
            packageName: node.package.name,
            category: "integrity",
            severity: config.scripts.failOnInstallScripts ? "high" : "medium",
            scoreImpact: config.scripts.failOnInstallScripts ? 75 : 50,
            title: "Install script present",
            explanation: `${node.package.name} declares install-time scripts: ${node.installScripts.join(", ")}.`,
            evidence: { installScripts: node.installScripts },
            recommendation: "Audit install scripts before allowing this dependency in CI."
        });
    }
    if ((metadata.daysSinceRelease ?? 999) <= 30) {
        findings.push({
            id: "popularity:new-package",
            packageId: node.id,
            packageName: node.package.name,
            category: "popularity",
            severity: "low",
            scoreImpact: 25,
            title: "Very new package",
            explanation: `${node.package.name} was released recently.`,
            evidence: { daysSinceRelease: metadata.daysSinceRelease },
            recommendation: "Wait for adoption or inspect the package manually before relying on it."
        });
    }
    if ((metadata.downloadsLastMonth ?? 1000) < 100 && !metadata.private) {
        findings.push({
            id: "popularity:low-adoption",
            packageId: node.id,
            packageName: node.package.name,
            category: "popularity",
            severity: "low",
            scoreImpact: 20,
            title: "Low adoption",
            explanation: "Available metadata indicates low download or adoption history.",
            evidence: { downloadsLastMonth: metadata.downloadsLastMonth },
            recommendation: "Inspect package provenance before approving it."
        });
    }
    if (metadata.suspiciousSimilarTo) {
        findings.push({
            id: "popularity:typosquat-similarity",
            packageId: node.id,
            packageName: node.package.name,
            category: "popularity",
            severity: "high",
            scoreImpact: 75,
            title: "Typosquatting similarity",
            explanation: `${node.package.name} is suspiciously similar to ${metadata.suspiciousSimilarTo}.`,
            evidence: { similarTo: metadata.suspiciousSimilarTo },
            recommendation: "Confirm the intended package name before merging."
        });
    }
    return findings;
}
function calculateDependencyScore(findings, weights) {
    const categoryScores = {
        vulnerability: 0,
        maintenance: 0,
        license: 0,
        integrity: 0,
        popularity: 0
    };
    for (const finding of findings) {
        if (finding.category === "policy")
            continue;
        categoryScores[finding.category] = Math.max(categoryScores[finding.category], finding.scoreImpact);
    }
    return clamp(categoryScores.vulnerability * weights.vulnerability +
        categoryScores.maintenance * weights.maintenance +
        categoryScores.license * weights.license +
        categoryScores.integrity * weights.integrity +
        categoryScores.popularity * weights.popularity);
}
//# sourceMappingURL=risk.js.map
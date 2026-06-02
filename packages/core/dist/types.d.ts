export type Ecosystem = "npm" | "pypi";
export type FindingCategory = "vulnerability" | "maintenance" | "license" | "integrity" | "popularity" | "policy";
export type Severity = "info" | "low" | "medium" | "high" | "critical";
export type ReportFormat = "table" | "json" | "markdown" | "sarif" | "cyclonedx";
export type PackageIdentity = {
    ecosystem: Ecosystem;
    name: string;
    version: string;
    purl: string;
};
export type DependencyNode = {
    id: string;
    package: PackageIdentity;
    direct: boolean;
    dev: boolean;
    optional: boolean;
    paths: string[][];
    requestedRange?: string;
    resolvedVersion: string;
    manifestPath: string;
    lockfilePath?: string;
    installScripts: string[];
    privatePackage: boolean;
};
export type AdvisoryMetadata = {
    id: string;
    severity: Severity;
    title: string;
    fixedVersion?: string;
    url?: string;
};
export type PackageMetadata = {
    license?: string | null;
    latestVersion?: string;
    daysSinceRelease?: number;
    daysSinceCommit?: number;
    maintainers?: number;
    downloadsLastMonth?: number;
    advisories?: AdvisoryMetadata[];
    installScripts?: string[];
    suspiciousSimilarTo?: string;
    archived?: boolean;
    deprecated?: string | boolean;
    private?: boolean;
    repositoryUrl?: string;
    ownerChangedRecently?: boolean;
};
export type RiskFinding = {
    id: string;
    packageId: string;
    packageName: string;
    category: FindingCategory;
    severity: Severity;
    scoreImpact: number;
    title: string;
    explanation: string;
    evidence: Record<string, unknown>;
    recommendation?: string;
    fixAvailable?: boolean;
    fixedVersion?: string;
};
export type DependencyRiskScore = {
    packageId: string;
    packageName: string;
    score: number;
    findings: RiskFinding[];
    confidence: "low" | "medium" | "high";
};
export type PolicyViolation = {
    id: string;
    severity: Severity;
    title: string;
    explanation: string;
    packageName?: string;
    findingId?: string;
};
export type PolicyEvaluation = {
    status: "pass" | "fail";
    violations: PolicyViolation[];
    warnings: PolicyViolation[];
};
export type RepositoryRisk = {
    score: number;
    status: "pass" | "fail";
    maxDirectDependencyScore: number;
    averageDirectDependencyScore: number;
    criticalFindings: number;
    highFindings: number;
};
export type RiskWeights = {
    vulnerability: number;
    maintenance: number;
    license: number;
    integrity: number;
    popularity: number;
};
export type IgnoreRule = {
    id: string;
    package: string;
    reason: string;
    expires: string;
};
export type DependencyRiskConfig = {
    version: 1;
    ecosystems: {
        npm: boolean;
        python: boolean;
    };
    scan: {
        include: string[];
        exclude: string[];
    };
    risk: {
        maxRepositoryScore: number;
        maxDependencyScore: number;
        weights: RiskWeights;
    };
    vulnerabilities: {
        failOn: Severity[];
        warnOn: Severity[];
        ignore: IgnoreRule[];
    };
    licenses: {
        allow: string[];
        deny: string[];
    };
    maintenance: {
        warnIfNoReleaseDays: number;
        failIfNoReleaseDays: number;
        warnIfArchived: boolean;
    };
    scripts: {
        warnOnInstallScripts: boolean;
        failOnInstallScripts: boolean;
    };
    report: {
        formats: ReportFormat[];
        outputDir: string;
    };
    github: {
        commentPr: boolean;
        annotate: boolean;
        collapsePassingReport: boolean;
    };
};
export type ScanReport = {
    generatedAt: string;
    rootPath: string;
    ecosystems: Ecosystem[];
    dependencies: DependencyNode[];
    graph: {
        edges: Array<{
            from: string;
            to: string;
        }>;
        directDependencyIds: string[];
        transitiveDependencyIds: string[];
    };
    scores: DependencyRiskScore[];
    repository: RepositoryRisk;
    policy: PolicyEvaluation;
    config: DependencyRiskConfig;
    metadataSources: string[];
};
export type ScanOptions = {
    rootPath?: string | undefined;
    config?: DependencyRiskConfig | undefined;
    configPath?: string | undefined;
    offline?: boolean | undefined;
    cacheDir?: string | undefined;
    now?: Date | undefined;
    ecosystems?: Ecosystem[] | undefined;
};
//# sourceMappingURL=types.d.ts.map
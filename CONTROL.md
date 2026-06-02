# CONTROL

## Status Contract

status_file: PLAN.md
goal_file: GOAL.md
attempt_log: ATTEMPTS.md
durable_notes: NOTES.md
update_memory_after: every_meaningful_check
check_control_before: phase_change, strategic_pivot, expensive_step

## Human Priorities

primary_priority: production_usable_local_v1
secondary_priority: evidence_quality

## Scope Knobs

allowed_files:
- AGENTS.md
- GOAL.md
- PLAN.md
- ATTEMPTS.md
- NOTES.md
- CONTROL.md
- package.json
- package-lock.json
- tsconfig*.json
- vitest.config.ts
- scripts/**
- packages/**
- docs/**
- examples/**
- .github/**
- dep-risk.schema.json
- README.md
- CONTRIBUTING.md
- SECURITY.md
- LICENSE

protected_files:
- .git/**

max_blast_radius: full_empty_project_scaffold

## Resource Knobs

max_runtime_per_step: none
max_parallel_jobs: 4
network_allowed: true
external_api_allowed: mocked_by_default

## Decision Gates

require_approval_for:
- publishing_to_npm_or_github
- external_account_setup
- destructive_git_operations
- adding_post_v1_ecosystems
- weakening_done_when
- requiring_cloud_backend

## Sidecar Inputs

sidecar_apply_cadence: manual_approval_only
nudge_file: none
human_overlay_file: none
review_queue_file: none

## Latest Human Nudge

Доведи весь цей проект до стабільної версії релізу.

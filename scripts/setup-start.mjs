#!/usr/bin/env node
/**
 * Unified guided setup wizard (`<pm> run setup:start`) for non-programmers.
 *
 * Orchestrates all 4 setup steps in order, skipping already-configured steps:
 *   Step 1/4: Cloudflare Auth (`setup:cloudflare`)
 *   Step 2/4: Local Env, Database & Hyperdrive (`setup:staging`)
 *   Step 3/4: GitHub Repo & Branch Protection (`setup:github`)
 *   Step 4/4: Final Readiness Check (`setup:check`)
 *
 * Flags:
 *   --dry-run   Preview which steps would run vs skip without executing mutating scripts
 *   --force     Re-run steps 1-3 even when their readiness checks already pass
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
}

const SETUP_STEP_DEFS = [
  {
    step: 1,
    totalSteps: 4,
    id: 'cloudflare',
    title: 'Cloudflare Auth',
    npmScript: 'setup:cloudflare',
    checkArgs: ['scripts/setup-cloudflare.mjs', 'check'],
    runArgs: ['scripts/setup-cloudflare.mjs'],
    alwaysRun: false,
  },
  {
    step: 2,
    totalSteps: 4,
    id: 'staging',
    title: 'Local Env, Database & Hyperdrive',
    npmScript: 'setup:staging',
    checkArgs: ['scripts/setup-infra.mjs', 'check'],
    runArgs: ['scripts/setup-infra.mjs', 'staging'],
    alwaysRun: false,
  },
  {
    step: 3,
    totalSteps: 4,
    id: 'github',
    title: 'GitHub Repo & Branch Protection',
    npmScript: 'setup:github',
    checkArgs: ['scripts/setup-github.mjs', 'check'],
    runArgs: ['scripts/setup-github.mjs'],
    alwaysRun: false,
  },
  {
    step: 4,
    totalSteps: 4,
    id: 'check',
    title: 'Final Readiness Check',
    npmScript: 'setup:check',
    checkArgs: null,
    runArgs: ['scripts/setup-infra.mjs', 'check'],
    alwaysRun: true,
  },
]

/**
 * Parse CLI arguments for `setup-start.mjs`.
 */
export function parseSetupStartArgs(argv = []) {
  let dryRun = false
  let force = false
  let help = false

  for (const arg of argv) {
    if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--force' || arg === '-f') {
      force = true
    } else if (arg === '--help' || arg === '-h') {
      help = true
    } else {
      throw new Error(
        `Unknown option "${arg}". Usage: node scripts/setup-start.mjs [--dry-run] [--force]`,
      )
    }
  }

  return { dryRun, force, help }
}

/**
 * Detect the project's package manager (`bun`, `pnpm`, or `npm`).
 */
export function detectPackageManager(rootDir) {
  const pkgPath = join(rootDir, 'package.json')
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
      if (typeof pkg.packageManager === 'string') {
        if (pkg.packageManager.startsWith('bun@')) return 'bun'
        if (pkg.packageManager.startsWith('pnpm@')) return 'pnpm'
        if (pkg.packageManager.startsWith('npm@')) return 'npm'
      }
    } catch {
      // Fall through to lockfile detection
    }
  }
  if (
    existsSync(join(rootDir, 'pnpm-workspace.yaml')) ||
    existsSync(join(rootDir, 'pnpm-lock.yaml'))
  ) {
    return 'pnpm'
  }
  if (existsSync(join(rootDir, 'package-lock.json'))) return 'npm'
  return 'bun'
}

/**
 * Determine whether a step's read-only check indicates the step is already configured.
 */
export function evaluateStepReadiness(stepId, checkResult) {
  if (!checkResult || checkResult.status !== 0) return false
  if (stepId === 'github') {
    const combined = `${checkResult.stdout || ''}\n${checkResult.stderr || ''}`
    if (/no github origin remote configured/i.test(combined)) {
      return false
    }
  }
  return true
}

/**
 * Build the 4-step execution plan for `setup:start` given step readiness and flags.
 */
export function buildSetupStartPlan({ readiness = {}, force = false, dryRun = false } = {}) {
  return SETUP_STEP_DEFS.map((def) => {
    const ready = def.alwaysRun
      ? null
      : typeof readiness[def.id] === 'boolean'
        ? readiness[def.id]
        : null

    let action = 'run'
    let reason = 'needs_setup'

    if (def.alwaysRun) {
      action = 'run'
      reason = 'always_run'
    } else if (force) {
      action = 'run'
      reason = 'forced'
    } else if (ready === true) {
      action = 'skip'
      reason = 'already_configured'
    }

    return {
      ...def,
      ready,
      action,
      reason,
      dryRun: Boolean(dryRun),
    }
  })
}

function defaultRunCommand(args, { cwd = process.cwd(), inherit = false } = {}) {
  return spawnSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : 'pipe',
  })
}

/**
 * Run the 4-step guided setup wizard with idempotent skipping, `--dry-run`, and `--force`.
 */
export function runSetupStart({
  rootDir = process.cwd(),
  dryRun = false,
  force = false,
  runCommand = defaultRunCommand,
  log = console.log,
  error = console.error,
} = {}) {
  const pm = detectPackageManager(rootDir)
  const modeTags = []
  if (dryRun) modeTags.push('--dry-run')
  if (force) modeTags.push('--force')
  const modeSuffix = modeTags.length > 0 ? ` (${modeTags.join(' ')})` : ''

  log(`\n${C.bold}${C.cyan}=== Guided Setup Wizard (setup:start)${modeSuffix} ===${C.reset}`)
  log(
    `${C.dim}Checks each prerequisite in order and skips steps that are already configured.${C.reset}`,
  )

  const results = []

  for (const def of SETUP_STEP_DEFS) {
    log(`\n${C.bold}Step ${def.step}/${def.totalSteps}: ${def.title}${C.reset} (${def.npmScript})`)

    let ready = null
    if (!def.alwaysRun && !force) {
      const checkRes = runCommand(def.checkArgs, { cwd: rootDir, inherit: false })
      ready = evaluateStepReadiness(def.id, checkRes)
    }

    const [planned] = buildSetupStartPlan({
      readiness: ready === null ? {} : { [def.id]: ready },
      force,
      dryRun,
    }).filter((item) => item.id === def.id)

    if (planned.action === 'skip') {
      log(
        dryRun
          ? `  ${C.green}✓ Already configured (would skip)${C.reset}`
          : `  ${C.green}✓ Already configured (skipped)${C.reset}`,
      )
      results.push({ ...planned, status: 'skipped' })
      continue
    }

    if (dryRun) {
      const forceNote = planned.reason === 'forced' ? ' (--force)' : ''
      log(`  ${C.cyan}→ [dry-run] Would run:${C.reset} node ${def.runArgs.join(' ')}${forceNote}`)
      results.push({ ...planned, status: 'dry_run' })
      continue
    }

    log(`  ${C.dim}Running ${def.npmScript}...${C.reset}`)
    const execRes = runCommand(def.runArgs, { cwd: rootDir, inherit: true })
    const exitCode = execRes?.status ?? 1

    if (exitCode !== 0) {
      results.push({ ...planned, status: 'failed', exitCode })
      if (def.id === 'check') {
        error(
          `\n${C.yellow}Some readiness checks failed.${C.reset} Fix the items above and re-run \`${pm} run setup:start\`.`,
        )
      } else {
        error(
          `\n${C.red}Step ${def.step}/${def.totalSteps} (${def.npmScript}) failed (exit ${exitCode}).${C.reset} Fix the issue above and re-run \`${pm} run setup:start\` — completed steps will be skipped automatically.`,
        )
      }
      return { ok: false, dryRun, force, pm, results }
    }

    results.push({ ...planned, status: 'completed', exitCode: 0 })
  }

  if (dryRun) {
    const runCount = results.filter((r) => r.action === 'run').length
    const skipCount = results.filter((r) => r.action === 'skip').length
    log(
      `\n${C.cyan}Dry run complete:${C.reset} ${runCount} step(s) would run, ${skipCount} step(s) would be skipped. No changes were made.\n`,
    )
    return { ok: true, dryRun, force, pm, results }
  }

  log(`\n${C.green}${C.bold}All setup steps passed!${C.reset} Your local workspace is ready.`)
  log(`Next command: ${C.cyan}${pm} run dev${C.reset}\n`)
  return { ok: true, dryRun, force, pm, results }
}

function main() {
  const parsed = parseSetupStartArgs(process.argv.slice(2))
  if (parsed.help) {
    console.log(
      [
        'Usage: node scripts/setup-start.mjs [--dry-run] [--force]',
        '',
        'Runs the 4-step guided setup wizard:',
        '  Step 1/4: Cloudflare Auth (setup:cloudflare)',
        '  Step 2/4: Local Env, Database & Hyperdrive (setup:staging)',
        '  Step 3/4: GitHub Repo & Branch Protection (setup:github)',
        '  Step 4/4: Final Readiness Check (setup:check)',
      ].join('\n'),
    )
    return
  }

  const rootDir = resolve(process.cwd())
  const result = runSetupStart({
    rootDir,
    dryRun: parsed.dryRun,
    force: parsed.force,
  })
  process.exitCode = result.ok ? 0 : 1
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  try {
    main()
  } catch (err) {
    console.error(
      `${C.red}Setup wizard failed:${C.reset} ${err instanceof Error ? err.message : String(err)}`,
    )
    process.exit(1)
  }
}

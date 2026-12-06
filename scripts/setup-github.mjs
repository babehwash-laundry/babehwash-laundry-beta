#!/usr/bin/env node
/**
 * Self-service interactive GitHub SSH & full-access `gh auth` setup CLI.
 *
 * Run directly in your own terminal so credentials & SSH keys stay local:
 *   - `setup:github`         : interactive gh auth, full-access scopes, SSH key, ssh-agent, remote origin, ruleset & environments
 *   - `setup:github protect` : apply/update best-practice GitHub Ruleset & Environments on `main` & `staging`
 *   - `setup:github check`   : read-only readiness check (never prints tokens or private keys)
 */

import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, hostname } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import readline from 'node:readline'
import { pathToFileURL } from 'node:url'

import { formatResponsivePrompt } from './setup-infra.mjs'

export const FULL_ACCESS_SCOPES = [
  'repo',
  'workflow',
  'read:org',
  'gist',
  'project',
  'admin:public_key',
  'delete_repo',
]

export const DEFAULT_RULESET_NAME = 'Protect main & staging'
export const DEFAULT_NO_DELETE_RULESET_NAME = 'Prevent deletion of main & staging'
export const DEFAULT_ENVIRONMENTS = [
  { name: 'staging', branch: 'staging' },
  { name: 'production', branch: 'main' },
]

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
}

function sanitizeAccountSlug(username) {
  return String(username || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Parse `gh auth status` output into structured account objects.
 */
export function parseGhAuthStatus(output) {
  if (!output) return []
  const accounts = []
  let current = null

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim()
    const accountMatch = line.match(/Logged in to \S+ account ([^\s(]+)/i)
    if (accountMatch) {
      if (current) accounts.push(current)
      current = {
        username: accountMatch[1],
        active: false,
        protocol: '',
        scopes: [],
      }
      continue
    }

    if (!current) continue

    const activeMatch = line.match(/Active account:\s*(true|false)/i)
    if (activeMatch) {
      current.active = activeMatch[1].toLowerCase() === 'true'
      continue
    }

    const protoMatch = line.match(/Git operations protocol:\s*(\S+)/i)
    if (protoMatch) {
      current.protocol = protoMatch[1].toLowerCase()
      continue
    }

    const scopesMatch = line.match(/Token scopes:\s*(.+)$/i)
    if (scopesMatch) {
      current.scopes = scopesMatch[1]
        .split(',')
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean)
    }
  }

  if (current) accounts.push(current)
  return accounts
}

/**
 * Return required scopes that are missing from `existingScopes`.
 */
export function getMissingScopes(existingScopes, requiredScopes = FULL_ACCESS_SCOPES) {
  const existing = new Set((existingScopes || []).map((s) => s.trim()).filter(Boolean))
  return requiredScopes.filter((scope) => !existing.has(scope))
}

/**
 * Build SSH Host alias for github.com (default or per-account).
 */
export function buildSshHostAlias(username, multiAccount) {
  if (!multiAccount) return 'github.com'
  const slug = sanitizeAccountSlug(username)
  if (!slug) throw new Error('Username is required to build a multi-account SSH host alias.')
  return `github.com-${slug}`
}

/**
 * Build SSH private key path (~/.ssh/id_ed25519 or ~/.ssh/id_ed25519_<slug>).
 */
export function buildSshKeyPath(homeDir, username, multiAccount) {
  if (!multiAccount) return join(homeDir, '.ssh', 'id_ed25519')
  const slug = sanitizeAccountSlug(username)
  if (!slug) throw new Error('Username is required to build a multi-account SSH key path.')
  return join(homeDir, '.ssh', `id_ed25519_${slug}`)
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Idempotently insert or replace a `Host <hostAlias>` block in `~/.ssh/config`.
 */
export function upsertSshConfigBlock(existingConfig, { hostAlias, identityFile, isMac }) {
  const startMarker = `# >>> setup-github:${hostAlias}`
  const endMarker = `# <<< setup-github:${hostAlias}`

  const blockLines = [
    startMarker,
    `Host ${hostAlias}`,
    '  HostName github.com',
    '  User git',
    `  IdentityFile ${identityFile}`,
    '  IdentitiesOnly yes',
  ]
  if (isMac) {
    blockLines.push('  AddKeysToAgent yes', '  UseKeychain yes')
  }
  blockLines.push(endMarker)
  const block = blockLines.join('\n')

  const normalized = (existingConfig || '').replace(/\r\n/g, '\n')
  const markerRegex = new RegExp(
    `${escapeRegExp(startMarker)}[\\s\\S]*?${escapeRegExp(endMarker)}\\n?`,
    'm',
  )

  if (markerRegex.test(normalized)) {
    const replaced = normalized.replace(markerRegex, `${block}\n`)
    return `${replaced.replace(/\n+$/, '')}\n`
  }

  const hostBlockRegex = new RegExp(
    `^Host\\s+${escapeRegExp(hostAlias)}\\s*$(?:\\n(?:[ \\t]+.*|\\s*$))*`,
    'm',
  )
  if (hostBlockRegex.test(normalized)) {
    const replaced = normalized.replace(hostBlockRegex, `${block}\n`)
    return `${replaced.replace(/\n+$/, '')}\n`
  }

  const trimmed = normalized.replace(/\n+$/, '')
  if (!trimmed) return `${block}\n`
  return `${trimmed}\n\n${block}\n`
}

/**
 * Parse SSH or HTTPS GitHub remote URL into `{ owner, repo, hostAlias, protocol }`.
 */
export function parseGitRemoteRepo(remoteUrl) {
  if (!remoteUrl) return null
  const trimmed = remoteUrl.trim()

  const scpMatch = trimmed.match(/^git@([^:]+):([^/]+)\/([^/]+?)(?:\.git)?$/i)
  if (scpMatch) {
    return {
      hostAlias: scpMatch[1],
      owner: scpMatch[2],
      repo: scpMatch[3],
      protocol: 'ssh',
    }
  }

  const sshUrlMatch = trimmed.match(/^ssh:\/\/git@([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?$/i)
  if (sshUrlMatch) {
    return {
      hostAlias: sshUrlMatch[1],
      owner: sshUrlMatch[2],
      repo: sshUrlMatch[3],
      protocol: 'ssh',
    }
  }

  const httpsMatch = trimmed.match(/^https?:\/\/([^/]+)\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/i)
  if (httpsMatch) {
    return {
      hostAlias: httpsMatch[1],
      owner: httpsMatch[2],
      repo: httpsMatch[3],
      protocol: 'https',
    }
  }

  return null
}

/**
 * Build SSH remote URL from host alias, owner, and repo name.
 */
export function buildSshRemoteUrl({ hostAlias, owner, repo }) {
  return `git@${hostAlias}:${owner}/${repo}.git`
}

/**
 * Inspect GitHub CLI & git origin readiness without printing sensitive data.
 */
export function inspectGithubSetupState({ ghStatusOutput, remoteUrl }) {
  const items = []
  const accounts = parseGhAuthStatus(ghStatusOutput)
  const activeAccount = accounts.find((a) => a.active) || null

  if (!activeAccount) {
    items.push({
      area: 'gh auth',
      status: 'missing',
      detail: 'No active GitHub CLI account found. Run setup:github to log in.',
    })
  } else {
    items.push({
      area: 'gh auth',
      status: 'ok',
      detail: `Active account: ${activeAccount.username} (protocol: ${activeAccount.protocol || 'unknown'})`,
    })

    const missingScopes = getMissingScopes(activeAccount.scopes)
    if (missingScopes.length > 0) {
      items.push({
        area: 'gh scopes',
        status: 'warn',
        detail: `Missing recommended full-access scopes: ${missingScopes.join(', ')}`,
      })
    } else {
      items.push({
        area: 'gh scopes',
        status: 'ok',
        detail: 'All full-access scopes granted',
      })
    }
  }

  const parsedRemote = parseGitRemoteRepo(remoteUrl)
  if (!parsedRemote) {
    items.push({
      area: 'git origin',
      status: 'warn',
      detail: 'No GitHub origin remote configured in this directory',
    })
  } else {
    items.push({
      area: 'git origin',
      status: parsedRemote.protocol === 'ssh' ? 'ok' : 'warn',
      detail:
        parsedRemote.protocol === 'ssh'
          ? `SSH remote: ${parsedRemote.owner}/${parsedRemote.repo} (host: ${parsedRemote.hostAlias})`
          : `HTTPS remote detected (${parsedRemote.owner}/${parsedRemote.repo}); SSH is recommended`,
    })

    if (
      activeAccount &&
      parsedRemote.owner.toLowerCase() !== activeAccount.username.toLowerCase()
    ) {
      items.push({
        area: 'account/owner match',
        status: 'warn',
        detail: `Active gh user (${activeAccount.username}) differs from origin owner (${parsedRemote.owner}); fine if it is an organization you belong to`,
      })
    } else if (activeAccount) {
      items.push({
        area: 'account/owner match',
        status: 'ok',
        detail: `Matches origin owner (${parsedRemote.owner})`,
      })
    }
  }

  return items
}

/**
 * Extract unconditional job `name:` values under `jobs:` from `.github/workflows/ci.yml`.
 * Jobs with a job-level `if:` condition (e.g. PR-only `Branch Policy`) are skipped so
 * rulesets only require checks that run on every PR/push.
 */
export function detectCiCheckContexts(workflowYaml) {
  if (!workflowYaml) return []
  const contexts = []
  const seen = new Set()
  let inJobs = false
  let jobIndent = null
  let propIndent = null
  let currentJob = null

  const flushJob = () => {
    if (!currentJob || currentJob.hasIf || !currentJob.name) return
    if (!seen.has(currentJob.name)) {
      seen.add(currentJob.name)
      contexts.push(currentJob.name)
    }
  }

  for (const rawLine of workflowYaml.split(/\r?\n/)) {
    if (/^jobs\s*:\s*(?:#.*)?$/.test(rawLine)) {
      inJobs = true
      jobIndent = null
      propIndent = null
      currentJob = null
      continue
    }
    if (!inJobs) continue

    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    if (/^\S/.test(rawLine)) {
      flushJob()
      currentJob = null
      inJobs = false
      continue
    }

    const indent = rawLine.match(/^ */)[0].length
    if (jobIndent === null) {
      jobIndent = indent
    }

    if (indent === jobIndent) {
      flushJob()
      currentJob = /^[A-Za-z0-9_.-]+\s*:/.test(trimmed) ? { name: '', hasIf: false } : null
      propIndent = null
      continue
    }

    if (!currentJob) continue

    if (propIndent === null && indent > jobIndent) {
      propIndent = indent
    }

    if (indent !== propIndent) continue

    if (/^if\s*:/.test(trimmed)) {
      currentJob.hasIf = true
      continue
    }

    const jobNameMatch = trimmed.match(/^name\s*:\s*(.+)$/)
    if (jobNameMatch) {
      currentJob.name = jobNameMatch[1].trim().replace(/^['"]|['"]$/g, '')
    }
  }

  flushJob()
  return contexts
}

/**
 * Build GitHub repository settings payload to auto-delete head branches after PR merge.
 */
export function buildRepositorySettingsPayload() {
  return {
    delete_branch_on_merge: true,
  }
}

/**
 * Build zero-bypass GitHub Repository Ruleset payload to forbid deleting `main` & `staging`.
 */
export function buildNoDeleteRulesetPayload({
  name = DEFAULT_NO_DELETE_RULESET_NAME,
  branches = ['main', 'staging'],
} = {}) {
  return {
    name,
    target: 'branch',
    enforcement: 'active',
    conditions: {
      ref_name: {
        include: branches.map((b) => (b.startsWith('refs/heads/') ? b : `refs/heads/${b}`)),
        exclude: [],
      },
    },
    bypass_actors: [],
    rules: [{ type: 'deletion' }],
  }
}

/**
 * Build best-practice GitHub Repository Ruleset payload for `main` & `staging`.
 */
export function buildBranchProtectionRulesetPayload({
  name = DEFAULT_RULESET_NAME,
  branches = ['main', 'staging'],
  requiredApprovals = 0,
  ciCheckContexts = [],
} = {}) {
  const rules = [
    { type: 'deletion' },
    { type: 'non_fast_forward' },
    {
      type: 'pull_request',
      parameters: {
        required_approving_review_count: requiredApprovals,
        dismiss_stale_reviews_on_push: true,
        require_code_owner_review: false,
        require_last_push_approval: false,
        required_review_thread_resolution: true,
      },
    },
  ]

  if (ciCheckContexts.length > 0) {
    rules.push({
      type: 'required_status_checks',
      parameters: {
        strict_required_status_checks_policy: true,
        do_not_enforce_on_create: false,
        required_status_checks: ciCheckContexts.map((context) => ({ context })),
      },
    })
  }

  return {
    name,
    target: 'branch',
    enforcement: 'active',
    conditions: {
      ref_name: {
        include: branches.map((b) => (b.startsWith('refs/heads/') ? b : `refs/heads/${b}`)),
        exclude: [],
      },
    },
    bypass_actors: [
      {
        actor_id: 5,
        actor_type: 'RepositoryRole',
        bypass_mode: 'always',
      },
    ],
    rules,
  }
}

/**
 * Classify GitHub Ruleset API errors into plan restrictions vs hard API errors.
 */
export function classifyRulesetApiError(errorOutput) {
  if (
    /upgrade to github pro|403|not available on your plan|make this repository public/i.test(
      errorOutput || '',
    )
  ) {
    return 'plan_restricted'
  }
  return 'api_error'
}

/**
 * Build GitHub Environment and deployment branch-policy payloads for `staging` and `production`.
 */
export function buildEnvironmentPayloads(environments = DEFAULT_ENVIRONMENTS) {
  return environments.map(({ name, branch }) => ({
    name,
    branch,
    environmentPayload: {
      deployment_branch_policy: {
        protected_branches: false,
        custom_branch_policies: true,
      },
    },
    branchPolicyPayload: {
      name: branch,
      type: 'branch',
    },
  }))
}

/**
 * Classify GitHub Environment API errors into plan restrictions (403/422) vs hard API errors.
 */
export function classifyEnvironmentApiError(errorOutput) {
  if (
    /upgrade to github pro|not available on your plan|make this repository public|HTTP 403|HTTP 422|\b403\b|\b422\b/i.test(
      errorOutput || '',
    )
  ) {
    return 'plan_restricted'
  }
  return 'api_error'
}

// ---------------------------------------------------------------------------
// Interactive Terminal & Tooling Helpers
// ---------------------------------------------------------------------------

function createRl() {
  return readline.createInterface({ input: process.stdin, output: process.stdout })
}

/**
 * Temporarily restore canonical TTY mode before spawning an interactive child process
 * so prompts like "Press Enter to open..." receive newline input normally.
 */
export function withCanonicalTty(rl, fn) {
  rl.pause()
  const wasRaw = Boolean(process.stdin.isTTY && process.stdin.isRaw)
  if (wasRaw) {
    process.stdin.setRawMode(false)
  }
  try {
    return fn()
  } finally {
    if (wasRaw && process.stdin.isTTY) {
      process.stdin.setRawMode(true)
    }
    rl.resume()
  }
}

export function resolveActiveAccountGitEmail(username, run = runCmd, rootDir = process.cwd()) {
  const emailsRes = run('gh', ['api', 'user/emails'], { cwd: rootDir })
  if (emailsRes.status === 0 && emailsRes.stdout) {
    try {
      const emails = JSON.parse(emailsRes.stdout)
      if (Array.isArray(emails) && emails.length > 0) {
        const primary =
          emails.find((entry) => entry && entry.primary && entry.email) ||
          emails.find((entry) => entry && entry.verified && entry.email) ||
          emails.find((entry) => entry && entry.email)
        if (primary?.email) return primary.email
      }
    } catch {
      // Fall through to user profile lookup
    }
  }

  const userRes = run('gh', ['api', 'user'], { cwd: rootDir })
  if (userRes.status === 0 && userRes.stdout) {
    try {
      const user = JSON.parse(userRes.stdout)
      const login = user?.login || username
      if (user?.id && login) {
        return `${user.id}+${login}@users.noreply.github.com`
      }
    } catch {
      // Fall through to noreply fallback
    }
  }

  return `${username}@users.noreply.github.com`
}

export function resolveLocalGitIdentityDefaults({
  localName = '',
  localEmail = '',
  activeUsername,
  activeEmail = '',
}) {
  const trimmedName = localName.trim()
  const trimmedEmail = localEmail.trim()
  const defaultName = trimmedName || activeUsername
  const defaultEmail =
    trimmedEmail || activeEmail.trim() || `${activeUsername}@users.noreply.github.com`
  const shouldPromptDefault =
    !trimmedName || !trimmedEmail || trimmedName.toLowerCase() !== activeUsername.toLowerCase()

  return { defaultName, defaultEmail, shouldPromptDefault }
}

function askResponsive(rl, question, suffix, plainSuffix) {
  const { header, prompt } = formatResponsivePrompt(
    question,
    suffix,
    process.stdout.columns || 80,
    { plainSuffix },
  )
  if (header) process.stdout.write(header)
  return new Promise((resolveAnswer) => rl.question(prompt, resolveAnswer))
}

function promptText(rl, question, defaultValue = '') {
  const suffix = defaultValue ? ` ${C.dim}(${defaultValue})${C.reset}` : ''
  const plainSuffix = defaultValue ? ` (${defaultValue})` : ''
  return askResponsive(rl, question, suffix, plainSuffix).then(
    (answer) => answer.trim() || defaultValue,
  )
}

function promptConfirm(rl, question, defaultYes = true) {
  const hint = defaultYes ? 'Y/n' : 'y/N'
  return askResponsive(rl, question, ` ${C.dim}(${hint})${C.reset}`, ` (${hint})`).then(
    (answer) => {
      const normalized = answer.trim().toLowerCase()
      if (!normalized) return defaultYes
      return normalized === 'y' || normalized === 'yes'
    },
  )
}

// Per-process GitHub token for the chosen account. Never mutates ~/.config/gh/hosts.yml
// (never switches the global gh account), so parallel workspaces cannot race on the active gh account.
let selectedGhToken = ''

function runCmd(cmd, args, { cwd = process.cwd(), inherit = false, input } = {}) {
  const env = { ...process.env }
  if (cmd === 'gh' && selectedGhToken) env.GH_TOKEN = selectedGhToken
  return spawnSync(cmd, args, {
    cwd,
    env,
    input,
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : 'pipe',
  })
}

function ghApiRequest(rootDir, { method = 'GET', endpoint, payload, run = runCmd }) {
  const args = ['api']
  if (method && method !== 'GET') {
    args.push('--method', method)
  }
  args.push(
    '-H',
    'Accept: application/vnd.github+json',
    '-H',
    'X-GitHub-Api-Version: 2022-11-28',
    endpoint,
  )
  const options = { cwd: rootDir }
  if (payload !== undefined) {
    args.push('--input', '-')
    options.input = JSON.stringify(payload)
  }
  return run('gh', args, options)
}

function readCiCheckContexts(rootDir) {
  const ciPath = join(rootDir, '.github/workflows/ci.yml')
  if (!existsSync(ciPath)) return []
  return detectCiCheckContexts(readFileSync(ciPath, 'utf8'))
}

function applyRepositoryBranchCleanupSettings(rootDir, { owner, repo }) {
  const patchRes = ghApiRequest(rootDir, {
    method: 'PATCH',
    endpoint: `/repos/${owner}/${repo}`,
    payload: buildRepositorySettingsPayload(),
  })

  if (patchRes.status !== 0) {
    const errText = `${patchRes.stderr || ''}\n${patchRes.stdout || ''}`.trim()
    return { status: 'error', message: errText }
  }

  runCmd('git', ['config', '--local', 'fetch.prune', 'true'], { cwd: rootDir })
  console.log(
    `${C.green}Branch cleanup enabled:${C.reset} auto-delete merged head branches on ${owner}/${repo} and local \`fetch.prune=true\`.`,
  )
  return { status: 'updated', message: '' }
}

function upsertRepositoryRuleset(rootDir, { owner, repo, existingRulesets, payload, detail }) {
  const existing = existingRulesets.find((r) => r?.name === payload.name)
  const method = existing ? 'PUT' : 'POST'
  const endpoint = existing
    ? `/repos/${owner}/${repo}/rulesets/${existing.id}`
    : `/repos/${owner}/${repo}/rulesets`

  const saveRes = ghApiRequest(rootDir, { method, endpoint, payload })

  if (saveRes.status !== 0) {
    const errText = `${saveRes.stderr || ''}\n${saveRes.stdout || ''}`.trim()
    if (classifyRulesetApiError(errText) === 'plan_restricted') {
      console.log(
        `${C.yellow}Ruleset skipped:${C.reset} GitHub Rulesets on private repositories require GitHub Pro, Team, or Enterprise (or a public repository).`,
      )
      return { status: 'skipped_plan', message: errText }
    }
    return { status: 'error', message: errText }
  }

  const status = existing ? 'updated' : 'created'
  console.log(
    `${C.green}Ruleset ${status}:${C.reset} "${payload.name}" on ${owner}/${repo}${detail}`,
  )
  return { status, message: '' }
}

function applyBranchProtectionRuleset(
  rootDir,
  { owner, repo, ciCheckContexts = [], requiredApprovals = 0 },
) {
  const listRes = ghApiRequest(rootDir, {
    method: 'GET',
    endpoint: `/repos/${owner}/${repo}/rulesets`,
  })

  if (listRes.status !== 0) {
    const errText = `${listRes.stderr || ''}\n${listRes.stdout || ''}`.trim()
    if (classifyRulesetApiError(errText) === 'plan_restricted') {
      console.log(
        `${C.yellow}Ruleset skipped:${C.reset} GitHub Rulesets on private repositories require GitHub Pro, Team, or Enterprise (or a public repository).`,
      )
      return { status: 'skipped_plan', message: errText }
    }
    return { status: 'error', message: errText }
  }

  let existingRulesets = []
  try {
    const parsed = JSON.parse(listRes.stdout || '[]')
    if (Array.isArray(parsed)) existingRulesets = parsed
  } catch {
    existingRulesets = []
  }

  const noDeleteRes = upsertRepositoryRuleset(rootDir, {
    owner,
    repo,
    existingRulesets,
    payload: buildNoDeleteRulesetPayload(),
    detail: ' (zero-bypass deletion lock)',
  })
  if (noDeleteRes.status !== 'created' && noDeleteRes.status !== 'updated') {
    return noDeleteRes
  }

  const ciDetail = ` (CI checks: ${ciCheckContexts.length > 0 ? ciCheckContexts.join(', ') : 'none'})`
  return upsertRepositoryRuleset(rootDir, {
    owner,
    repo,
    existingRulesets,
    payload: buildBranchProtectionRulesetPayload({ ciCheckContexts, requiredApprovals }),
    detail: ciDetail,
  })
}

function parseBranchPoliciesResponse(stdout) {
  try {
    const parsed = JSON.parse(stdout || '{}')
    if (Array.isArray(parsed?.branch_policies)) return parsed.branch_policies
    if (Array.isArray(parsed)) return parsed
  } catch {
    // Ignore malformed JSON and treat as empty policy list
  }
  return []
}

function ensureSingleGitHubEnvironment(rootDir, { owner, repo, env, run, log }) {
  const envEndpoint = `/repos/${owner}/${repo}/environments/${env.name}`
  const policiesEndpoint = `${envEndpoint}/deployment-branch-policies`

  const handlePlanOrError = (
    res,
    { allowBareEnvFallback = false, environmentCreated = true } = {},
  ) => {
    const errText = `${res.stderr || ''}\n${res.stdout || ''}`.trim()
    if (classifyEnvironmentApiError(errText) !== 'plan_restricted') {
      return { name: env.name, branch: env.branch, status: 'error', message: errText }
    }

    let created = environmentCreated
    if (allowBareEnvFallback) {
      const fallbackRes = ghApiRequest(rootDir, {
        method: 'PUT',
        endpoint: envEndpoint,
        payload: {},
        run,
      })
      created = fallbackRes.status === 0
    }

    log(
      `${C.yellow}Environment protection skipped (${env.name}):${C.reset} ${
        created ? 'environment created without branch restriction because ' : ''
      }custom deployment branch policies on private repositories require GitHub Pro, Team, or Enterprise (or a public repository).`,
    )
    return {
      name: env.name,
      branch: env.branch,
      status: 'skipped_plan',
      environmentCreated: created,
      message: errText,
    }
  }

  const putRes = ghApiRequest(rootDir, {
    method: 'PUT',
    endpoint: envEndpoint,
    payload: env.environmentPayload,
    run,
  })
  if (putRes.status !== 0) {
    return handlePlanOrError(putRes, { allowBareEnvFallback: true })
  }

  const listRes = ghApiRequest(rootDir, {
    method: 'GET',
    endpoint: policiesEndpoint,
    run,
  })
  if (listRes.status !== 0) {
    return handlePlanOrError(listRes)
  }

  const existingPolicies = parseBranchPoliciesResponse(listRes.stdout)
  const hasPolicy = existingPolicies.some(
    (policy) => policy?.name === env.branch && (!policy?.type || policy.type === 'branch'),
  )
  if (hasPolicy) {
    log(
      `${C.green}Environment ready:${C.reset} "${env.name}" on ${owner}/${repo} (branch policy: ${env.branch})`,
    )
    return { name: env.name, branch: env.branch, status: 'unchanged' }
  }

  const postRes = ghApiRequest(rootDir, {
    method: 'POST',
    endpoint: policiesEndpoint,
    payload: env.branchPolicyPayload,
    run,
  })
  if (postRes.status !== 0) {
    return handlePlanOrError(postRes)
  }

  log(
    `${C.green}Environment configured:${C.reset} "${env.name}" on ${owner}/${repo} (branch policy: ${env.branch})`,
  )
  return { name: env.name, branch: env.branch, status: 'configured' }
}

/**
 * Idempotently create/update `staging` and `production` GitHub Environments with custom
 * branch deployment policies (`staging` -> `staging`, `production` -> `main`), handling
 * plan-restricted 403/422 responses gracefully without failing setup.
 */
export function ensureGitHubEnvironments(
  rootDir,
  { owner, repo, environments = DEFAULT_ENVIRONMENTS } = {},
  run = runCmd,
  log = console.log,
) {
  if (!owner || !repo) {
    return {
      status: 'error',
      environments: [],
      message: 'Repository owner and name are required.',
    }
  }

  const results = []
  for (const env of buildEnvironmentPayloads(environments)) {
    const envResult = ensureSingleGitHubEnvironment(rootDir, { owner, repo, env, run, log })
    results.push(envResult)
    if (envResult.status === 'error') {
      return { status: 'error', environments: results, message: envResult.message }
    }
  }

  const prodResult = results.find((r) => r.name === 'production')
  if (prodResult) {
    const envSettingsUrl = `https://github.com/${owner}/${repo}/settings/environments`
    if (prodResult.status === 'skipped_plan') {
      log(
        `${C.yellow}Next step (production):${C.reset} Upgrade to GitHub Pro, Team, or Enterprise (or make the repo public), then enable Required Reviewers and restrict deployment branches to \`${prodResult.branch}\` at ${envSettingsUrl}`,
      )
    } else {
      log(
        `${C.cyan}Next step (production):${C.reset} Enable Required Reviewers in GitHub Settings -> Environments -> production (${envSettingsUrl}) to require manual approval before production deployments.`,
      )
    }
  }

  const hasSkippedPlan = results.some((r) => r.status === 'skipped_plan')
  return {
    status: hasSkippedPlan ? 'skipped_plan' : 'configured',
    environments: results,
    message: '',
  }
}

/**
 * Ensure local `main` and `staging` branches exist and are pushed to `origin`, so the first
 * `staging -> main` release PR works immediately. Never force-pushes or rewrites existing refs.
 * `run` is injectable for tests.
 */
export function ensureInitialBranches(rootDir, run = runCmd, log = console.log) {
  const result = { created: [], pushed: [], skipped: false }
  const hasCommit = run('git', ['rev-parse', '--verify', 'HEAD'], { cwd: rootDir }).status === 0
  if (!hasCommit) {
    log(
      `${C.yellow}No commits yet:${C.reset} commit once, then re-run \`setup:github\` to create and push \`main\` + \`staging\`.`,
    )
    result.skipped = true
    return result
  }
  for (const branch of ['main', 'staging']) {
    const exists =
      run('git', ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: rootDir })
        .status === 0
    if (!exists) {
      const res = run('git', ['branch', branch, 'HEAD'], { cwd: rootDir })
      if (res.status === 0) {
        result.created.push(branch)
        log(`${C.green}Created local branch:${C.reset} ${branch}`)
      } else {
        log(`${C.yellow}Could not create ${branch}:${C.reset} ${(res.stderr || '').trim()}`)
        continue
      }
    }
    const remoteHas = run('git', ['ls-remote', '--exit-code', '--heads', 'origin', branch], {
      cwd: rootDir,
    })
    if (remoteHas.status === 0) continue
    const push = run('git', ['push', '-u', 'origin', `${branch}:${branch}`], { cwd: rootDir })
    if (push.status === 0) {
      result.pushed.push(branch)
      log(`${C.green}Pushed branch to origin:${C.reset} ${branch}`)
    } else {
      log(`${C.yellow}Could not push ${branch}:${C.reset} ${(push.stderr || '').trim()}`)
    }
  }
  return result
}

function getGhStatusOutput() {
  const res = runCmd('gh', ['auth', 'status'])
  return `${res.stdout || ''}\n${res.stderr || ''}`.trim()
}

function getOriginRemoteUrl(rootDir) {
  const res = runCmd('git', ['remote', 'get-url', 'origin'], { cwd: rootDir })
  return res.status === 0 ? (res.stdout || '').trim() : ''
}

function printStatusTable(items) {
  console.log(`\n${C.bold}GitHub CLI & SSH Readiness Check${C.reset}`)
  let hasMissing = false
  for (const item of items) {
    const badge =
      item.status === 'ok'
        ? `${C.green}OK${C.reset}`
        : item.status === 'warn'
          ? `${C.yellow}WARN${C.reset}`
          : `${C.red}MISSING${C.reset}`
    if (item.status === 'missing') hasMissing = true
    console.log(`  [${badge}] ${item.area} — ${C.dim}${item.detail}${C.reset}`)
  }
  console.log('')
  return !hasMissing
}

async function runCheckCommand(rootDir) {
  const ghInstalled = runCmd('gh', ['--version']).status === 0
  if (!ghInstalled) {
    console.error(`${C.red}GitHub CLI (gh) is not installed.${C.reset}`)
    return false
  }
  const items = inspectGithubSetupState({
    ghStatusOutput: getGhStatusOutput(),
    remoteUrl: getOriginRemoteUrl(rootDir),
  })
  return printStatusTable(items)
}

async function runInteractiveSetup(rootDir) {
  console.log(`\n${C.bold}${C.cyan}=== Self-Service GitHub SSH & gh Auth Setup ===${C.reset}`)
  console.log(
    `${C.dim}Runs locally in your terminal. Tokens and private keys never enter AI chat.${C.reset}\n`,
  )

  const ghVersion = runCmd('gh', ['--version'])
  if (ghVersion.status !== 0) {
    console.error(`${C.red}GitHub CLI (gh) is not installed.${C.reset}`)
    console.error('Install via Homebrew: `brew install gh` or https://cli.github.com/')
    process.exitCode = 1
    return
  }

  const rl = createRl()
  try {
    // Step B: Account selection / login & full-access scopes
    let accounts = parseGhAuthStatus(getGhStatusOutput())
    let activeAccount = null
    let chosenUsername = ''

    if (accounts.length > 0) {
      console.log(`${C.bold}Existing GitHub CLI accounts:${C.reset}`)
      accounts.forEach((acc, idx) => {
        const tag = acc.active ? ` ${C.green}(active)${C.reset}` : ''
        console.log(`  ${idx + 1}. ${acc.username}${tag}`)
      })
      console.log(`  ${accounts.length + 1}. Log in to a new GitHub account`)

      const defaultChoice = String(Math.max(1, accounts.findIndex((a) => a.active) + 1))
      const choiceStr = await promptText(rl, 'Choose account number', defaultChoice)
      const choice = Number.parseInt(choiceStr, 10)

      if (choice >= 1 && choice <= accounts.length) {
        const chosen = accounts[choice - 1]
        chosenUsername = chosen.username
        if (!chosen.active) {
          const tokenRes = runCmd('gh', [
            'auth',
            'token',
            '--hostname',
            'github.com',
            '--user',
            chosen.username,
          ])
          const token = (tokenRes.stdout || '').trim()
          if (tokenRes.status !== 0 || !token) {
            throw new Error(`Failed to read gh token for ${chosen.username}.`)
          }
          selectedGhToken = token
          console.log(
            `${C.green}Using gh account ${chosen.username} for this run (global gh state untouched).${C.reset}`,
          )
        }
      } else {
        const loginRes = withCanonicalTty(rl, () =>
          runCmd(
            'gh',
            [
              'auth',
              'login',
              '--hostname',
              'github.com',
              '--git-protocol',
              'ssh',
              '--web',
              '--scopes',
              FULL_ACCESS_SCOPES.join(','),
            ],
            { inherit: true },
          ),
        )
        if (loginRes.status !== 0) {
          throw new Error('gh auth login failed or was cancelled.')
        }
      }
    } else {
      console.log('No authenticated GitHub CLI accounts found. Starting browser login...')
      const loginRes = withCanonicalTty(rl, () =>
        runCmd(
          'gh',
          [
            'auth',
            'login',
            '--hostname',
            'github.com',
            '--git-protocol',
            'ssh',
            '--web',
            '--scopes',
            FULL_ACCESS_SCOPES.join(','),
          ],
          { inherit: true },
        ),
      )
      if (loginRes.status !== 0) {
        throw new Error('gh auth login failed or was cancelled.')
      }
    }

    accounts = parseGhAuthStatus(getGhStatusOutput())
    activeAccount =
      (chosenUsername && accounts.find((a) => a.username === chosenUsername)) ||
      accounts.find((a) => a.active)
    if (!activeAccount) {
      throw new Error('Could not determine active GitHub account after login.')
    }

    const missingScopes = getMissingScopes(activeAccount.scopes)
    if (missingScopes.length > 0) {
      const doRefresh = await promptConfirm(
        rl,
        `\nActive account "${activeAccount.username}" is missing full-access scopes (${missingScopes.join(', ')}). Refresh now?`,
        true,
      )
      if (doRefresh && selectedGhToken) {
        console.log(
          `${C.yellow}Run \`gh auth refresh -h github.com -s ${FULL_ACCESS_SCOPES.join(',')}\` after making ${activeAccount.username} the active gh account; skipped to keep global gh state untouched.${C.reset}`,
        )
      } else if (doRefresh) {
        withCanonicalTty(rl, () =>
          runCmd(
            'gh',
            [
              'auth',
              'refresh',
              '--hostname',
              'github.com',
              '--scopes',
              FULL_ACCESS_SCOPES.join(','),
            ],
            { inherit: true },
          ),
        )
      }
    }

    // Step C: SSH key & Multi-account config
    const multiAccount = await promptConfirm(
      rl,
      `\nUse per-account SSH key & host alias (github.com-${sanitizeAccountSlug(activeAccount.username)}) for multi-account isolation?`,
      accounts.length > 1,
    )

    const homeDir = homedir()
    const keyPath = buildSshKeyPath(homeDir, activeAccount.username, multiAccount)
    const pubKeyPath = `${keyPath}.pub`
    const hostAlias = buildSshHostAlias(activeAccount.username, multiAccount)

    mkdirSync(dirname(keyPath), { recursive: true, mode: 0o700 })

    if (!existsSync(keyPath)) {
      const email = await promptText(
        rl,
        'Email comment for new ed25519 SSH key',
        `${activeAccount.username}@users.noreply.github.com`,
      )
      const keygenRes = withCanonicalTty(rl, () =>
        runCmd('ssh-keygen', ['-t', 'ed25519', '-C', email, '-f', keyPath], {
          inherit: true,
        }),
      )
      if (keygenRes.status !== 0) {
        throw new Error('ssh-keygen failed.')
      }
    } else {
      console.log(`${C.green}Reusing existing SSH key:${C.reset} ${keyPath}`)
    }

    // Add to ssh-agent
    const isMac = process.platform === 'darwin'
    const agentRes = isMac
      ? runCmd('ssh-add', ['--apple-use-keychain', keyPath])
      : runCmd('ssh-add', [keyPath])
    if (agentRes.status !== 0 && isMac) {
      runCmd('ssh-add', [keyPath])
    }

    if (multiAccount) {
      const sshConfigPath = join(homeDir, '.ssh', 'config')
      const existingConfig = existsSync(sshConfigPath) ? readFileSync(sshConfigPath, 'utf8') : ''
      const nextConfig = upsertSshConfigBlock(existingConfig, {
        hostAlias,
        identityFile: keyPath,
        isMac,
      })
      writeFileSync(sshConfigPath, nextConfig, 'utf8')
      chmodSync(sshConfigPath, 0o600)
      console.log(`${C.green}Updated ~/.ssh/config for host alias:${C.reset} ${hostAlias}`)
    }

    // Step D: Upload public key to GitHub if missing
    if (existsSync(pubKeyPath)) {
      const pubContent = readFileSync(pubKeyPath, 'utf8').trim()
      const pubBody = pubContent.split(/\s+/)[1] || pubContent
      const keysList = runCmd('gh', ['ssh-key', 'list'])
      const alreadyUploaded =
        keysList.status === 0 && pubBody && (keysList.stdout || '').includes(pubBody)

      if (alreadyUploaded) {
        console.log(`${C.green}SSH public key is already registered on GitHub.${C.reset}`)
      } else {
        const keyTitle = `${hostname()}-${activeAccount.username}`
        const addRes = runCmd('gh', ['ssh-key', 'add', pubKeyPath, '--title', keyTitle])
        if (addRes.status === 0) {
          console.log(`${C.green}Uploaded SSH public key to GitHub (${keyTitle}).${C.reset}`)
        } else {
          console.log(
            `${C.yellow}Could not auto-upload SSH key:${C.reset} ${(addRes.stderr || addRes.stdout).trim()}`,
          )
        }
      }
    }

    // Step E: Test SSH authentication
    console.log(`${C.dim}Testing SSH connection to git@${hostAlias}...${C.reset}`)
    const sshTest = runCmd('ssh', [
      '-T',
      '-o',
      'BatchMode=yes',
      '-o',
      'StrictHostKeyChecking=accept-new',
      `git@${hostAlias}`,
    ])
    const sshCombined = `${sshTest.stdout || ''}\n${sshTest.stderr || ''}`
    if (sshTest.status === 0 || /successfully authenticated/i.test(sshCombined)) {
      console.log(`${C.green}SSH authentication verified for git@${hostAlias}.${C.reset}`)
    } else {
      console.log(
        `${C.yellow}SSH check warning:${C.reset} ${sshCombined.trim() || 'Could not verify SSH connection.'}`,
      )
    }

    // Step F: Optional Git origin & local identity setup
    const inGitRepo =
      runCmd('git', ['rev-parse', '--is-inside-work-tree'], { cwd: rootDir }).status === 0
    if (inGitRepo) {
      const existingOrigin = getOriginRemoteUrl(rootDir)
      const parsedOrigin = parseGitRemoteRepo(existingOrigin)

      if (!existingOrigin) {
        const action = await promptText(
          rl,
          '\nNo `origin` remote found. [1 = Create new GitHub repo, 2 = Connect existing repo, 3 = Skip]',
          '1',
        )
        if (action === '1') {
          const defaultRepoName = rootDir.split('/').pop() || 'my-app'
          const repoSlug = await promptText(
            rl,
            'Repository name (<owner>/<repo> or <repo>)',
            `${activeAccount.username}/${defaultRepoName}`,
          )
          const isPrivate = await promptConfirm(rl, 'Make repository private?', true)
          const createRes = withCanonicalTty(rl, () =>
            runCmd(
              'gh',
              [
                'repo',
                'create',
                repoSlug,
                isPrivate ? '--private' : '--public',
                '--source=.',
                '--remote=origin',
              ],
              { cwd: rootDir, inherit: true },
            ),
          )
          if (createRes.status === 0 && multiAccount) {
            const createdRemote = parseGitRemoteRepo(getOriginRemoteUrl(rootDir))
            if (createdRemote) {
              const aliasedUrl = buildSshRemoteUrl({
                hostAlias,
                owner: createdRemote.owner,
                repo: createdRemote.repo,
              })
              runCmd('git', ['remote', 'set-url', 'origin', aliasedUrl], { cwd: rootDir })
              console.log(
                `${C.green}Updated origin URL to multi-account alias:${C.reset} ${aliasedUrl}`,
              )
            }
          }
        } else if (action === '2') {
          const owner = await promptText(rl, 'GitHub owner/org', activeAccount.username)
          const repo = await promptText(rl, 'Repository name', rootDir.split('/').pop() || '')
          if (owner && repo) {
            const remoteUrl = buildSshRemoteUrl({ hostAlias, owner, repo })
            runCmd('git', ['remote', 'add', 'origin', remoteUrl], { cwd: rootDir })
            console.log(`${C.green}Added origin:${C.reset} ${remoteUrl}`)
          }
        }
      } else if (
        parsedOrigin &&
        (parsedOrigin.protocol !== 'ssh' || parsedOrigin.hostAlias !== hostAlias)
      ) {
        const targetUrl = buildSshRemoteUrl({
          hostAlias,
          owner: parsedOrigin.owner,
          repo: parsedOrigin.repo,
        })
        const switchRemote = await promptConfirm(
          rl,
          `\nUpdate origin remote from "${existingOrigin}" to "${targetUrl}"?`,
          false,
        )
        if (switchRemote) {
          runCmd('git', ['remote', 'set-url', 'origin', targetUrl], { cwd: rootDir })
          console.log(`${C.green}Updated origin URL to:${C.reset} ${targetUrl}`)
        }
      }

      const localName = (
        runCmd('git', ['config', '--local', 'user.name'], { cwd: rootDir }).stdout || ''
      ).trim()
      const localEmail = (
        runCmd('git', ['config', '--local', 'user.email'], { cwd: rootDir }).stdout || ''
      ).trim()
      const activeEmail = localEmail
        ? ''
        : resolveActiveAccountGitEmail(activeAccount.username, runCmd, rootDir)
      const { defaultName, defaultEmail, shouldPromptDefault } = resolveLocalGitIdentityDefaults({
        localName,
        localEmail,
        activeUsername: activeAccount.username,
        activeEmail,
      })

      const setLocalIdentity = await promptConfirm(
        rl,
        'Configure repo-local git user.name and user.email?',
        shouldPromptDefault,
      )
      if (setLocalIdentity) {
        const gitName = await promptText(rl, 'git user.name', defaultName)
        const gitEmail = await promptText(rl, 'git user.email', defaultEmail)
        runCmd('git', ['config', '--local', 'user.name', gitName], { cwd: rootDir })
        runCmd('git', ['config', '--local', 'user.email', gitEmail], { cwd: rootDir })
        console.log(`${C.green}Updated repo-local git identity.${C.reset}`)
      }

      const finalOrigin = parseGitRemoteRepo(getOriginRemoteUrl(rootDir))
      if (finalOrigin) {
        ensureInitialBranches(rootDir)
        const cleanupRes = applyRepositoryBranchCleanupSettings(rootDir, {
          owner: finalOrigin.owner,
          repo: finalOrigin.repo,
        })
        if (cleanupRes.status === 'error') {
          console.log(`${C.yellow}Branch cleanup warning:${C.reset} ${cleanupRes.message}`)
        }

        const protectBranches = await promptConfirm(
          rl,
          '\nApply best-practice GitHub Ruleset to protect `main` & `staging` (owner/admin bypass only)?',
          true,
        )
        if (protectBranches) {
          const ciCheckContexts = readCiCheckContexts(rootDir)
          const needsTeamReview = await promptConfirm(
            rl,
            'Require >= 1 approving review per PR (team collaboration)? Solo maintainers should keep No.',
            false,
          )
          const requiredApprovals = needsTeamReview
            ? Math.max(
                1,
                Number.parseInt(await promptText(rl, 'Required approving reviews', '1'), 10) || 1,
              )
            : 0
          const res = applyBranchProtectionRuleset(rootDir, {
            owner: finalOrigin.owner,
            repo: finalOrigin.repo,
            ciCheckContexts,
            requiredApprovals,
          })
          if (res.status === 'error') {
            console.log(`${C.yellow}Ruleset warning:${C.reset} ${res.message}`)
          }
        }

        const envRes = ensureGitHubEnvironments(rootDir, {
          owner: finalOrigin.owner,
          repo: finalOrigin.repo,
        })
        if (envRes.status === 'error') {
          console.log(`${C.yellow}Environments warning:${C.reset} ${envRes.message}`)
        }
      }
    }

    // Step G: Final non-secret readiness summary
    printStatusTable(
      inspectGithubSetupState({
        ghStatusOutput: getGhStatusOutput(),
        remoteUrl: getOriginRemoteUrl(rootDir),
      }),
    )
  } finally {
    rl.close()
  }
}

async function runProtectCommand(rootDir) {
  const origin = parseGitRemoteRepo(getOriginRemoteUrl(rootDir))
  if (!origin) {
    console.error(
      `${C.red}No GitHub \`origin\` remote found in ${rootDir}.${C.reset} Run \`setup:github\` first.`,
    )
    return false
  }
  const cleanupRes = applyRepositoryBranchCleanupSettings(rootDir, {
    owner: origin.owner,
    repo: origin.repo,
  })
  if (cleanupRes.status === 'error') {
    console.error(
      `${C.red}Failed to enable automatic merged branch deletion:${C.reset} ${cleanupRes.message}`,
    )
    return false
  }
  const ciCheckContexts = readCiCheckContexts(rootDir)
  const res = applyBranchProtectionRuleset(rootDir, {
    owner: origin.owner,
    repo: origin.repo,
    ciCheckContexts,
  })
  if (res.status === 'error') {
    console.error(`${C.red}Failed to apply branch protection ruleset:${C.reset} ${res.message}`)
    return false
  }
  const envRes = ensureGitHubEnvironments(rootDir, {
    owner: origin.owner,
    repo: origin.repo,
  })
  if (envRes.status === 'error') {
    console.error(`${C.red}Failed to configure GitHub Environments:${C.reset} ${envRes.message}`)
    return false
  }
  return true
}

async function main() {
  const rootDir = resolve(process.cwd())
  const command = (process.argv[2] || '').toLowerCase()

  if (command === 'check') {
    const ok = await runCheckCommand(rootDir)
    process.exitCode = ok ? 0 : 1
    return
  }

  if (command === 'protect') {
    const ok = await runProtectCommand(rootDir)
    process.exitCode = ok ? 0 : 1
    return
  }

  if (!command || command === 'setup') {
    await runInteractiveSetup(rootDir)
    return
  }

  console.log('Usage: node scripts/setup-github.mjs [setup|protect|check]')
  process.exitCode = 1
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  main().catch((err) => {
    console.error(
      `${C.red}GitHub setup failed:${C.reset} ${err instanceof Error ? err.message : String(err)}`,
    )
    process.exit(1)
  })
}

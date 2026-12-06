#!/usr/bin/env node
/**
 * Self-service interactive Cloudflare Wrangler Auth setup CLI.
 *
 * Run directly in your own terminal so OAuth credentials stay local:
 *   - `setup:cloudflare`       : select/create Wrangler auth profile, bind to project dir, verify whoami
 *   - `setup:cloudflare check` : read-only readiness check (never prints tokens)
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import readline from 'node:readline'
import { pathToFileURL } from 'node:url'

import { formatResponsivePrompt } from './setup-infra.mjs'

const PLACEHOLDER_PATTERN = /REPLACE_WITH_/i

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
}

/**
 * Normalize a Cloudflare Wrangler auth profile name to lowercase alphanumeric + hyphens.
 */
export function sanitizeProfileName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Parse `wrangler auth list` output (table or bullet list) into `{ name, active }[]`.
 */
export function parseWranglerAuthList(output) {
  if (!output) return []
  const profiles = []
  const seen = new Set()

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    if (/^[┌├└─┬┼┴]+$/.test(line)) continue
    if (/^(?:▲|⛅|─|No auth profiles)/i.test(line)) continue

    if (line.includes('│') || line.includes('|')) {
      const cells = line
        .split(/[│|]/)
        .map((c) => c.trim())
        .filter(Boolean)
      if (cells.length === 0) continue
      const first = cells[0]
      if (/^(?:profile|name)$/i.test(first)) continue

      const active =
        /\(active\)/i.test(line) ||
        (cells[1] !== undefined && cells[1] !== '-' && cells[1].length > 0)
      const name = first.replace(/\s*\(active\)\s*/i, '').trim()
      if (name && !seen.has(name)) {
        seen.add(name)
        profiles.push({ name, active })
      }
      continue
    }

    const bulletMatch = line.match(/^[-*]\s+([^\s(]+)(?:\s+\((active)\))?/i)
    if (bulletMatch) {
      const name = bulletMatch[1].trim()
      const active = Boolean(bulletMatch[2])
      if (name && !seen.has(name)) {
        seen.add(name)
        profiles.push({ name, active })
      }
    }
  }

  return profiles
}

/**
 * Parse `wrangler whoami` output into `{ authenticated, email, accounts }`.
 */
export function parseWranglerWhoami(output) {
  if (!output || /you are not authenticated|not logged in/i.test(output)) {
    return { authenticated: false, email: '', accounts: [] }
  }

  const emailMatch = output.match(/associated with the email\s+([^\s.]+@[^\s.]+(?:\.[^\s.]+)+)/i)
  const email = emailMatch ? emailMatch[1].replace(/[.'"]+$/, '') : ''

  const accounts = []
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line.includes('│') && !line.includes('|')) continue
    const cells = line
      .split(/[│|]/)
      .map((c) => c.trim())
      .filter(Boolean)
    if (cells.length < 2) continue
    const [name, id] = cells
    if (/^account\s+name$/i.test(name) || /^account\s+id$/i.test(id)) continue
    if (/^[a-f0-9]{32}$/i.test(id)) {
      accounts.push({ name, id })
    }
  }

  const authenticated = Boolean(email || accounts.length > 0 || /you are logged in/i.test(output))
  return { authenticated, email, accounts }
}

/**
 * Find the `{ ... }` block following `"<key>": {` (JSONC aware: skips strings and comments).
 */
function findJsoncObjectRange(content, key, from = 0, until = content.length) {
  const keyRegex = new RegExp(`"${key}"\\s*:\\s*\\{`, 'g')
  keyRegex.lastIndex = from
  const keyMatch = keyRegex.exec(content)
  if (!keyMatch || keyMatch.index >= until) return null

  const open = keyMatch.index + keyMatch[0].length - 1
  let depth = 0
  for (let i = open; i < until; i += 1) {
    const ch = content[i]
    if (ch === '"') {
      i += 1
      while (i < until && content[i] !== '"') {
        if (content[i] === '\\') i += 1
        i += 1
      }
    } else if (ch === '/' && content[i + 1] === '/') {
      while (i < until && content[i] !== '\n') i += 1
    } else if (ch === '/' && content[i + 1] === '*') {
      const close = content.indexOf('*/', i + 2)
      i = close === -1 ? until : close + 1
    } else if (ch === '{') {
      depth += 1
    } else if (ch === '}') {
      depth -= 1
      if (depth === 0) return { start: open, end: i + 1 }
    }
  }
  return null
}

/**
 * Read the worker name (top-level) and the Hyperdrive ID from `env.staging`, falling back to the
 * top-level binding only when the file has no `env.staging` block.
 */
export function extractWranglerMeta(wranglerConfigContent) {
  if (!wranglerConfigContent) {
    return { workerName: '', hyperdriveId: '', hasStagingEnv: false }
  }
  const envRange = findJsoncObjectRange(wranglerConfigContent, 'env')
  const stagingRange = envRange
    ? findJsoncObjectRange(wranglerConfigContent, 'staging', envRange.start, envRange.end)
    : null

  const hyperdriveRegex = /"hyperdrive"\s*:\s*\[[\s\S]*?"id"\s*:\s*"([^"]*)"/
  const topLevel = stagingRange
    ? wranglerConfigContent.slice(0, stagingRange.start) +
      wranglerConfigContent.slice(stagingRange.end)
    : wranglerConfigContent
  const hyperdriveScope = stagingRange
    ? wranglerConfigContent.slice(stagingRange.start, stagingRange.end)
    : topLevel

  const nameMatch = topLevel.match(/"name"\s*:\s*"([^"]+)"/)
  const hyperdriveMatch = hyperdriveScope.match(hyperdriveRegex)
  return {
    workerName: nameMatch ? nameMatch[1] : '',
    hyperdriveId: hyperdriveMatch ? hyperdriveMatch[1] : '',
    hasStagingEnv: Boolean(stagingRange),
  }
}

/**
 * Inspect Cloudflare Wrangler auth & project binding readiness without leaking credentials.
 */
export function inspectCloudflareSetupState({
  whoamiOutput,
  authListOutput,
  wranglerConfigContent,
}) {
  const items = []
  const whoami = parseWranglerWhoami(whoamiOutput)
  const profiles = parseWranglerAuthList(authListOutput)

  if (!whoami.authenticated) {
    items.push({
      area: 'wrangler auth',
      status: 'missing',
      detail: 'Not authenticated. Run setup:cloudflare to log in or select a profile.',
    })
  } else {
    const accountLabel =
      whoami.accounts.length === 1
        ? `account: ${whoami.accounts[0].name} (${whoami.accounts[0].id.slice(0, 8)}...)`
        : `${whoami.accounts.length} account(s) accessible`
    items.push({
      area: 'wrangler auth',
      status: 'ok',
      detail: `${whoami.email || 'Authenticated'} — ${accountLabel}`,
    })
  }

  if (profiles.length === 0) {
    items.push({
      area: 'auth profiles',
      status: 'warn',
      detail: 'No named Wrangler auth profiles found; recommended for multi-account isolation.',
    })
  } else {
    const active = profiles.find((p) => p.active)
    items.push({
      area: 'auth profiles',
      status: 'ok',
      detail: active
        ? `${profiles.length} profile(s) found (active/bound: ${active.name})`
        : `${profiles.length} profile(s) found (${profiles.map((p) => p.name).join(', ')})`,
    })
  }

  if (wranglerConfigContent) {
    const meta = extractWranglerMeta(wranglerConfigContent)
    if (!meta.hyperdriveId || PLACEHOLDER_PATTERN.test(meta.hyperdriveId)) {
      items.push({
        area: 'apps/api/wrangler.jsonc',
        status: 'warn',
        detail: `Worker "${meta.workerName || 'unknown'}" staging Hyperdrive ID (env.staging) is still a placeholder; run setup:staging next.`,
      })
    } else {
      items.push({
        area: 'apps/api/wrangler.jsonc',
        status: 'ok',
        detail: `Worker "${meta.workerName || 'unknown'}" staging Hyperdrive ID configured`,
      })
    }
  }

  return items
}

// ---------------------------------------------------------------------------
// Interactive Terminal & Tooling Helpers
// ---------------------------------------------------------------------------

function createRl() {
  return readline.createInterface({ input: process.stdin, output: process.stdout })
}

/**
 * Temporarily restore canonical TTY mode before spawning an interactive child process
 * so prompts receive newline input normally.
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

function resolveWranglerRunner(rootDir) {
  const localBins = [
    join(rootDir, 'apps/api/node_modules/.bin/wrangler'),
    join(rootDir, 'node_modules/.bin/wrangler'),
  ]
  for (const bin of localBins) {
    if (existsSync(bin)) return { cmd: bin, prefixArgs: [] }
  }
  const bunCheck = spawnSync('bun', ['--version'], { encoding: 'utf8' })
  if (bunCheck.status === 0) return { cmd: 'bunx', prefixArgs: ['wrangler'] }
  return { cmd: 'npx', prefixArgs: ['--yes', 'wrangler'] }
}

function runWrangler(rootDir, args, { inherit = false, profile = '' } = {}) {
  const { cmd, prefixArgs } = resolveWranglerRunner(rootDir)
  const finalArgs = [...prefixArgs]
  if (profile) finalArgs.push('--profile', profile)
  finalArgs.push(...args)

  return spawnSync(cmd, finalArgs, {
    cwd: rootDir,
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : 'pipe',
  })
}

function readWranglerConfig(rootDir) {
  const wranglerPath = join(rootDir, 'apps/api/wrangler.jsonc')
  return existsSync(wranglerPath) ? readFileSync(wranglerPath, 'utf8') : ''
}

function printStatusTable(items) {
  console.log(`\n${C.bold}Cloudflare Wrangler Auth Readiness Check${C.reset}`)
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
  const whoamiRes = runWrangler(rootDir, ['whoami'])
  const authListRes = runWrangler(rootDir, ['auth', 'list'])
  const items = inspectCloudflareSetupState({
    whoamiOutput: `${whoamiRes.stdout || ''}\n${whoamiRes.stderr || ''}`,
    authListOutput: `${authListRes.stdout || ''}\n${authListRes.stderr || ''}`,
    wranglerConfigContent: readWranglerConfig(rootDir),
  })
  return printStatusTable(items)
}

async function runInteractiveSetup(rootDir) {
  console.log(`\n${C.bold}${C.cyan}=== Self-Service Cloudflare Wrangler Auth Setup ===${C.reset}`)
  console.log(
    `${C.dim}Runs locally in your terminal. OAuth credentials stay in Wrangler's local store.${C.reset}\n`,
  )

  const wranglerConfigContent = readWranglerConfig(rootDir)
  const meta = extractWranglerMeta(wranglerConfigContent)
  const suggestedProfile = sanitizeProfileName((meta.workerName || 'my-app').replace(/-api$/, ''))

  const listRes = runWrangler(rootDir, ['auth', 'list'])
  const authListOutput = `${listRes.stdout || ''}\n${listRes.stderr || ''}`
  const profiles = parseWranglerAuthList(authListOutput)

  const rl = createRl()
  try {
    let selectedProfile = ''

    if (profiles.length > 0) {
      console.log(`${C.bold}Existing Wrangler auth profiles:${C.reset}`)
      profiles.forEach((p, idx) => {
        const tag = p.active ? ` ${C.green}(bound/active)${C.reset}` : ''
        console.log(`  ${idx + 1}. ${p.name}${tag}`)
      })
    } else {
      console.log(`${C.dim}No named Wrangler auth profiles found yet.${C.reset}`)
    }

    const createOption = profiles.length + 1
    const loginOption = profiles.length + 2
    console.log(
      `  ${createOption}. Create a new named auth profile (recommended for multi-account)`,
    )
    console.log(`  ${loginOption}. Standard default login (wrangler login)`)

    const defaultChoice = profiles.length > 0 ? '1' : String(createOption)
    const choiceStr = await promptText(rl, 'Choose option number', defaultChoice)
    const choice = Number.parseInt(choiceStr, 10)

    if (choice >= 1 && choice <= profiles.length) {
      selectedProfile = profiles[choice - 1].name
    } else if (choice === createOption) {
      const rawName = await promptText(
        rl,
        'New Wrangler profile name (lowercase, hyphens)',
        suggestedProfile || 'default',
      )
      selectedProfile = sanitizeProfileName(rawName)
      if (!selectedProfile) throw new Error('Profile name cannot be empty.')

      const createRes = withCanonicalTty(rl, () =>
        runWrangler(rootDir, ['auth', 'create', selectedProfile], { inherit: true }),
      )
      if (createRes.status !== 0) {
        throw new Error(`wrangler auth create ${selectedProfile} failed.`)
      }
    } else {
      const loginRes = withCanonicalTty(rl, () =>
        runWrangler(rootDir, ['login'], { inherit: true }),
      )
      if (loginRes.status !== 0) {
        throw new Error('wrangler login failed.')
      }
    }

    if (selectedProfile) {
      const bindDir = await promptConfirm(
        rl,
        `\nBind profile "${selectedProfile}" to this project directory (wrangler auth activate ${selectedProfile} .)?`,
        true,
      )
      if (bindDir) {
        const actRes = withCanonicalTty(rl, () =>
          runWrangler(rootDir, ['auth', 'activate', selectedProfile, '.'], {
            inherit: true,
          }),
        )
        if (actRes.status === 0) {
          console.log(
            `${C.green}Bound Wrangler profile "${selectedProfile}" to ${rootDir}.${C.reset}`,
          )
        } else {
          console.log(
            `${C.yellow}Warning:${C.reset} Could not bind profile automatically. You can still pass \`--profile ${selectedProfile}\`.`,
          )
        }
      }
    }

    console.log(`\n${C.dim}Verifying Cloudflare identity (wrangler whoami)...${C.reset}`)
    const whoamiRes = runWrangler(rootDir, ['whoami'], { profile: selectedProfile })
    const whoamiOutput = `${whoamiRes.stdout || ''}\n${whoamiRes.stderr || ''}`
    const parsedWhoami = parseWranglerWhoami(whoamiOutput)

    if (parsedWhoami.authenticated) {
      console.log(`${C.green}Verified email:${C.reset} ${parsedWhoami.email || 'Authenticated'}`)
      if (parsedWhoami.accounts.length > 0) {
        console.log(`${C.bold}Accessible Cloudflare Accounts:${C.reset}`)
        for (const acc of parsedWhoami.accounts) {
          console.log(`  - ${acc.name}: ${C.cyan}${acc.id}${C.reset}`)
        }
      }
    } else {
      console.log(`${C.yellow}Could not verify whoami output automatically.${C.reset}`)
    }

    const updatedListRes = runWrangler(rootDir, ['auth', 'list'])
    printStatusTable(
      inspectCloudflareSetupState({
        whoamiOutput,
        authListOutput: `${updatedListRes.stdout || ''}\n${updatedListRes.stderr || ''}`,
        wranglerConfigContent,
      }),
    )
  } finally {
    rl.close()
  }
}

async function main() {
  const rootDir = resolve(process.cwd())
  const command = (process.argv[2] || '').toLowerCase()

  if (command === 'check') {
    const ok = await runCheckCommand(rootDir)
    process.exitCode = ok ? 0 : 1
    return
  }

  if (!command || command === 'setup') {
    await runInteractiveSetup(rootDir)
    return
  }

  console.log('Usage: node scripts/setup-cloudflare.mjs [setup|check]')
  process.exitCode = 1
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  main().catch((err) => {
    console.error(
      `${C.red}Cloudflare setup failed:${C.reset} ${err instanceof Error ? err.message : String(err)}`,
    )
    process.exit(1)
  })
}

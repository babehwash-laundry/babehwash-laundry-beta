import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const SCAN_TARGETS = ['README.md', 'docs', '.agents/rules/project-context.md']

const DOMAIN_LEAK_PATTERNS = [
  {
    id: 'domain-leak',
    regex: /(?:--|\bbg-|\btext-)?(?:expense|due)-soft\b|\b(?:bg|text)-(?:expense|due)\b/i,
    reason: 'Old finance-domain CSS token or utility class leaked into app-agnostic docs',
  },
]

const AI_SLOP_PATTERNS = [
  {
    id: 'ai-slop',
    regex: /\bnot (?:just|only|merely) [^.!?\n]{1,60}, but (?:also )?/i,
    reason: 'Formulaic "not X, but Y" phrasing',
  },
  {
    id: 'ai-slop',
    regex: /\b(?:furthermore|moreover|in addition|additionally)\b/i,
    reason: 'Canned transition word',
  },
  {
    id: 'ai-slop',
    regex:
      /\b(?:delve into|rich tapestry|testament to|ever-evolving landscape|game-changer|seamlessly|leverage the power|unlock the full potential|cutting-edge|revolutionize)\b/i,
    reason: 'AI-slop or marketing cliché',
  },
  {
    id: 'ai-slop',
    regex: /\b(?:feel free to|happy to help|hope this helps|let me know if you)\b/i,
    reason: 'Filler or cheerful sign-off',
  },
]

/**
 * Strip inline code spans and literal quoted phrases so style rules do not flag
 * intentional examples or quoted prohibitions.
 */
function stripCodeAndQuotes(line) {
  return line
    .replace(/`[^`]*`/g, ' ')
    .replace(/"[^"\n]*"/g, ' ')
    .replace(/“[^”\n]*”/g, ' ')
}

/**
 * Recursively collect all markdown files under a directory.
 */
function walkMarkdown(dir) {
  if (!existsSync(dir)) return []
  const entries = readdirSync(dir, { withFileTypes: true })
  const results = []
  for (const entry of entries) {
    const fullPath = resolve(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...walkMarkdown(fullPath))
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(fullPath)
    }
  }
  return results
}

/**
 * Collect all markdown files targeted by lint:docs relative to `rootDir`.
 */
export function collectMarkdownFiles(rootDir = DEFAULT_ROOT) {
  const files = []
  for (const target of SCAN_TARGETS) {
    const fullPath = resolve(rootDir, target)
    if (!existsSync(fullPath)) continue
    if (target.endsWith('.md')) {
      files.push(fullPath)
    } else {
      files.push(...walkMarkdown(fullPath))
    }
  }
  return files.sort()
}

/**
 * Lint a single markdown file's content and return an array of issue objects.
 *
 * @param {string} filePath - Absolute path to the markdown file
 * @param {string} content - UTF-8 file contents
 * @param {object} [options]
 * @param {string} [options.rootDir] - Repository root for relative display paths
 * @param {boolean} [options.linksOnly] - When true, skip phrasing/domain rules (e.g. historical handoffs)
 */
export function lintFileContent(filePath, content, options = {}) {
  const rootDir = options.rootDir ?? DEFAULT_ROOT
  const relPath = relative(rootDir, filePath).replaceAll('\\', '/')
  const linksOnly =
    options.linksOnly ?? (relPath.startsWith('docs/handoff/') || relPath === 'docs/handoff')

  const issues = []
  const lines = content.split(/\r?\n/)
  let fenceMarker = null

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const lineNum = i + 1

    const fenceMatch = line.match(/^\s*(```+|~~~+)/)
    if (fenceMatch) {
      const marker = fenceMatch[1][0]
      if (!fenceMarker) {
        fenceMarker = marker
      } else if (fenceMarker === marker) {
        fenceMarker = null
      }
      continue
    }

    if (fenceMarker) continue

    const lineWithoutInlineCode = line.replace(/`[^`]*`/g, '')
    for (const match of lineWithoutInlineCode.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const rawTarget = match[1].trim()
      const cleanTarget = rawTarget.split('#')[0].split('?')[0].trim()

      if (
        !cleanTarget ||
        /^(https?:|mailto:|tel:|#)/i.test(cleanTarget) ||
        cleanTarget.startsWith('//') ||
        /[{}<>]|\bNNNN\b/.test(cleanTarget)
      ) {
        continue
      }

      if (cleanTarget.startsWith('/')) {
        if (cleanTarget.startsWith('/docs/') || /\.[a-z0-9]+$/i.test(cleanTarget)) {
          const resolvedRootTarget = resolve(rootDir, cleanTarget.slice(1))
          if (!existsSync(resolvedRootTarget)) {
            issues.push({
              file: relPath,
              line: lineNum,
              rule: 'broken-link',
              message: `Broken root-relative link: ${rawTarget}`,
            })
          }
        }
        continue
      }

      const resolvedTarget = resolve(dirname(filePath), cleanTarget)
      if (!existsSync(resolvedTarget)) {
        issues.push({
          file: relPath,
          line: lineNum,
          rule: 'broken-link',
          message: `Broken relative link: ${rawTarget}`,
        })
      }
    }

    if (linksOnly) continue

    const prose = stripCodeAndQuotes(line)
    for (const pattern of [...DOMAIN_LEAK_PATTERNS, ...AI_SLOP_PATTERNS]) {
      const match = prose.match(pattern.regex)
      if (match) {
        issues.push({
          file: relPath,
          line: lineNum,
          rule: pattern.id,
          message: `${pattern.reason} ("${match[0].trim()}")`,
        })
      }
    }
  }

  issues.push(...checkHandoffOverview(relPath, content))

  return issues
}

const HANDOFF_OVERVIEW_PATTERN = /^docs\/handoff\/(\d{8})-[^/]+\/00-overview\.md$/
const HANDOFF_STRUCTURE_MIN_DATE = 20261203
const HANDOFF_CONFLICT_AUDIT_MIN_DATE = 20261205
const REQUIRED_OVERVIEW_SECTIONS = ['ADR Impact Assessment', 'Official Docs Verified']
const REQUIRED_CONFLICT_AUDIT_SECTION = 'Cross-Task Conflict & Semantic Audit'

/**
 * Handoff Overview Structural Check: overviews dated 20261203 or later must
 * carry non-empty ADR and official-docs sections, and 20261205 or later must
 * also carry Cross-Task Conflict & Semantic Audit. Runs regardless of `linksOnly`.
 */
function checkHandoffOverview(relPath, content) {
  const match = relPath.match(HANDOFF_OVERVIEW_PATTERN)
  if (!match) return []
  const handoffDate = Number(match[1])
  if (handoffDate < HANDOFF_STRUCTURE_MIN_DATE) return []

  const lines = content.split(/\r?\n/)
  const issues = []
  let fenceMarker = null
  const sections = new Map()
  let current = null
  for (const line of lines) {
    const fence = line.match(/^\s*(```+|~~~+)/)
    if (fence) {
      if (!fenceMarker) fenceMarker = fence[1][0]
      else if (fenceMarker === fence[1][0]) fenceMarker = null
    }
    const heading = !fenceMarker && !fence ? line.match(/^##\s+(.+?)\s*$/) : null
    if (heading) {
      current = heading[1]
      if (!sections.has(current)) sections.set(current, [])
      continue
    }
    if (current !== null) sections.get(current).push(line)
  }

  const requiredSections = [...REQUIRED_OVERVIEW_SECTIONS]
  if (handoffDate >= HANDOFF_CONFLICT_AUDIT_MIN_DATE) {
    requiredSections.push(REQUIRED_CONFLICT_AUDIT_SECTION)
  }

  for (const name of requiredSections) {
    if (!sections.has(name)) {
      issues.push({
        file: relPath,
        line: 1,
        rule: 'handoff-overview',
        message: `Missing required section "## ${name}"`,
      })
    } else if (sections.get(name).join('').trim() === '') {
      issues.push({
        file: relPath,
        line: 1,
        rule: 'handoff-overview',
        message: `Section "## ${name}" must not be empty`,
      })
    }
  }
  return issues
}

const ADR_DIRS = ['docs/adr']

/**
 * ADR Index Integrity Check: every NNNN-*.md (except the 0000 template) must be
 * listed in README.md of the same ADR directory.
 */
export function checkAdrIndex(rootDir = DEFAULT_ROOT) {
  const issues = []
  for (const adrDir of ADR_DIRS) {
    const dir = resolve(rootDir, adrDir)
    if (!existsSync(dir)) continue
    const readmePath = resolve(dir, 'README.md')
    const readme = existsSync(readmePath) ? readFileSync(readmePath, 'utf8') : ''
    const adrFiles = readdirSync(dir)
      .filter((name) => /^\d{4}-.+\.md$/.test(name) && name !== '0000-template.md')
      .sort()
    for (const name of adrFiles) {
      if (!readme.includes(name)) {
        issues.push({
          file: `${adrDir}/README.md`,
          line: 1,
          rule: 'adr-index',
          message: `ADR file not listed in README.md index: ${name}`,
        })
      }
    }
  }
  return issues
}

/**
 * Run documentation lint across all target files in `rootDir`.
 */
export function lintDocs(rootDir = DEFAULT_ROOT) {
  const files = collectMarkdownFiles(rootDir)
  const issues = []

  for (const filePath of files) {
    const content = readFileSync(filePath, 'utf8')
    issues.push(...lintFileContent(filePath, content, { rootDir }))
  }

  issues.push(...checkAdrIndex(rootDir))

  return { files, issues }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  const { files, issues } = lintDocs(DEFAULT_ROOT)
  if (issues.length > 0) {
    for (const issue of issues) {
      console.error(`${issue.file}:${issue.line} [${issue.rule}] ${issue.message}`)
    }
    console.error(`\nlint:docs failed (${files.length} files checked, ${issues.length} issue(s))`)
    process.exit(1)
  }
  console.log(`lint:docs passed (${files.length} files checked, 0 issues)`)
}

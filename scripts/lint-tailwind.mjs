import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT_DIR = process.cwd()
const WEB_SRC_DIR = join(ROOT_DIR, 'apps/web/src')
const APP_CSS_PATH = join(WEB_SRC_DIR, 'styles/app.css')

function resolveTailwindDir() {
  const candidates = [
    join(ROOT_DIR, 'apps/web/node_modules/tailwindcss'),
    join(ROOT_DIR, 'node_modules/tailwindcss'),
  ]
  for (const dir of candidates) {
    if (existsSync(join(dir, 'dist/lib.mjs'))) return dir
  }
  throw new Error('Could not locate tailwindcss/dist/lib.mjs. Run install first.')
}

const twDir = resolveTailwindDir()
const { __unstable__loadDesignSystem } = await import(
  pathToFileURL(join(twDir, 'dist/lib.mjs')).href
)
const TW_INDEX_CSS_PATH = join(twDir, 'index.css')

function walkSourceFiles(dir) {
  const files = []
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry)
    if (statSync(fullPath).isDirectory()) {
      files.push(...walkSourceFiles(fullPath))
    } else if (/\.(tsx?|css)$/.test(entry) && entry !== 'routeTree.gen.ts') {
      files.push(fullPath)
    }
  }
  return files.sort()
}

function buildDesignSystemCss() {
  const twCss = readFileSync(TW_INDEX_CSS_PATH, 'utf8')
  const appCss = readFileSync(APP_CSS_PATH, 'utf8')
  return appCss.replace(/@import\s+['"][^'"]+['"][^;]*;/g, (statement) =>
    statement.includes('tailwindcss') ? twCss : '',
  )
}

function isLikelyTailwindToken(token) {
  if (!token || token.length < 3) return false
  if (token.startsWith('http://') || token.startsWith('https://') || token.startsWith('/')) {
    return false
  }
  if (!token.includes('[') && !token.includes('!')) return false
  return /^[a-z0-9_!:@*/.[\]()-]+$/i.test(token)
}

const shouldFix = process.argv.includes('--fix')

const css = buildDesignSystemCss()
const designSystem = await __unstable__loadDesignSystem(css)
const files = walkSourceFiles(WEB_SRC_DIR)

const findings = []
const canonicalCache = new Map()

function getCanonical(token) {
  const cached = canonicalCache.get(token)
  if (cached !== undefined) return cached
  const [canonical] = designSystem.canonicalizeCandidates([token], { rem: 16 })
  const resolved = canonical ?? token
  canonicalCache.set(token, resolved)
  return resolved
}

for (const filePath of files) {
  const originalContent = readFileSync(filePath, 'utf8')
  const lines = originalContent.split('\n')
  let fileModified = false

  const updatedLines = lines.map((lineText, lineIndex) => {
    const tokenRegex = /[^\s"'`,;{}<>]+/g
    let match
    let nextLine = lineText
    const lineReplacements = []

    while ((match = tokenRegex.exec(lineText)) !== null) {
      const token = match[0]
      if (!isLikelyTailwindToken(token)) continue
      const canonical = getCanonical(token)
      if (canonical === token) continue

      findings.push({
        file: relative(ROOT_DIR, filePath),
        line: lineIndex + 1,
        column: match.index + 1,
        original: token,
        canonical,
      })

      if (shouldFix) {
        lineReplacements.push({
          start: match.index,
          end: match.index + token.length,
          replacement: canonical,
        })
      }
    }

    if (shouldFix && lineReplacements.length > 0) {
      fileModified = true
      for (let i = lineReplacements.length - 1; i >= 0; i -= 1) {
        const rep = lineReplacements[i]
        if (!rep) continue
        nextLine = nextLine.slice(0, rep.start) + rep.replacement + nextLine.slice(rep.end)
      }
    }

    return nextLine
  })

  if (shouldFix && fileModified) {
    writeFileSync(filePath, updatedLines.join('\n'), 'utf8')
  }
}

if (findings.length === 0) {
  console.log('Tailwind canonical check: 0 warnings.')
  process.exit(0)
}

for (const item of findings) {
  console.log(`${item.file}:${item.line}:${item.column}  ${item.original} -> ${item.canonical}`)
}

if (shouldFix) {
  console.log(`\nFixed ${findings.length} Tailwind canonical class warning(s).`)
  process.exit(0)
}

console.error(`\nFound ${findings.length} Tailwind canonical class warning(s).`)
process.exit(1)

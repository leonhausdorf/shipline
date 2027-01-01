// Reads shell commands the way the shell runs them: what starts a command counts, what is only mentioned does not.
// Pure rules without $.

/** An opening quote after one of these holds a command, not text: bash -c "npm test". */
const INLINE = /\b(?:(?:ba|z|da)?sh(?:\s+-\w+)*\s+-\w*c|(?:pwsh|powershell)(?:\.exe)?(?:\s+-\w+)*\s+-c(?:ommand)?)\s*$/i
/** A quote at the start of a command is the path of the program: "C:\Program Files\x\claude.exe" plugin test. */
const AT_START = /(?:^|[;&|\n(])\s*$/

/** Replaces quoted text by an empty string; quoted commands and program paths stay. */
function withoutQuotes(command: string): string {
  return command.replace(/\\[\s\S]|"((?:\\[\s\S]|[^"\\])*)"|'([^']*)'/g, (match: string, double: string | undefined, single: string | undefined, at: number) => {
    const text = double ?? single
    if (text === undefined) {
      return match
    }
    const before = command.slice(0, at)
    if (INLINE.test(before)) {
      return `;${withoutQuotes(text)};`
    }
    return AT_START.test(before) ? text.replace(/\s/g, '_') : "''"
  })
}

/** The single commands of a line, in their order. */
export function segmentsOf(command: string): string[] {
  return withoutQuotes(command)
    .split(/&&|\|\||[;|\n(){}]|&(?!\d|>)/)
    .map(one => one.trim())
    .filter(one => one !== '')
}

/** What may stand before the program: variables, wrappers and runners. */
const LEAD = [
  String.raw`\w+=\S*`,
  String.raw`(?:time|sudo|command|exec|nohup|then|do|else|!|env|cross-env|xargs|sail|\S*[\\/]sail|python[\d.]*\s+-m|py\s+-m|php|node)`,
  String.raw`timeout\s+\S+`,
  String.raw`(?:npx|bunx|pnpx|yarn|(?:pnpm|npm|bun|yarn)\s+(?:exec|dlx|x)|(?:uv|poetry|pdm|hatch|pipenv|rye)\s+run|bundle\s+exec|dotenv)(?:\s+-{1,2}[\w-]*)*`,
  String.raw`docker(?:-compose|\s+compose)?\s+(?:exec|run)(?:\s+-\S+)*\s+[\w.-]+`,
].join('|')
/** Options of a package manager before the script: --prefix web, --filter=app, -r. */
const PM = String.raw`(?:npm|pnpm|yarn|bun)(?:\s+(?:(?:--prefix|--filter|--workspace|--cwd|--dir|-C|-F|-w)\s+\S+|-{1,2}[\w-]+(?:=\S+)?))*\s+(?:run\s+)?`
const GIT = String.raw`git(?:\s+-[cC]\s+\S+)*\s+`

/** Matches `pattern` only where a command starts, also behind a path: node_modules/.bin/jest. */
const starts = (pattern: string): RegExp =>
  new RegExp(String.raw`^(?:(?:${LEAD})\s+)*(?:\S*[\\/])?(?:${pattern})(?:\.(?:exe|cmd|bat|phar))?(?=\s|$)`, 'i')

const CHECK = starts(
  [
    // PHP
    String.raw`artisan\s+test|pest|phpunit|phpstan|larastan|pint|psalm|composer\s+(?:run\s+|run-script\s+)?(?:test|lint|ci|check|stan|analyse)(?::[\w-]+)?`,
    // JavaScript and TypeScript
    PM + String.raw`(?:test|t|lint|typecheck|type-check|check|build)(?::[\w:-]+)?`,
    String.raw`vitest|jest|mocha|vue-tsc|tsc|svelte-check|eslint|oxlint|stylelint|playwright\s+test|cypress\s+run|biome\s+(?:check|lint|ci)|deno\s+(?:test|check|lint)`,
    String.raw`prettier\s+(?:.*\s)?(?:--check|-c)|(?:next|vite|nuxt|astro)\s+build`,
    String.raw`turbo\s+(?:run\s+)?(?:test|lint|build|check|typecheck|type-check)|nx\s+(?:(?:run-many|affected)(?:\s.*)?|test|lint|build)`,
    // Python
    String.raw`pytest|unittest|tox|nox|mypy|pyright|ruff\s+check|ruff\s+format\s+(?:.*\s)?--check|flake8|pylint`,
    // Other languages
    String.raw`cargo\s+(?:test|nextest|check|clippy|build)|go\s+(?:test|vet|build)|golangci-lint\s+run|dotnet(?:\.exe)?\s+(?:build|test)|alc`,
    String.raw`gradlew?(?:\.bat)?\s+(?:.*\s)?(?::?[\w-]+:)*(?:test\w*|check|build|lint\w*|assemble\w*)|mvnw?\s+(?:.*\s)?(?:test|verify|package|install|compile)`,
    String.raw`swift\s+(?:test|build)|swiftlint|xcodebuild\s+(?:.*\s)?(?:test|build|build-for-testing|test-without-building)`,
    String.raw`rspec|rubocop|(?:rails|rake)\s+(?:test|spec)(?::\w+)?|(?:flutter|dart)\s+(?:test|analyze)|mix\s+(?:test|credo|dialyzer)`,
    // Task runners and plugins
    String.raw`(?:make|just|task)\s+(?:.*\s)?(?:test|check|lint|build|ci)(?:[:-][\w-]+)?|shellcheck|claude(?:\.exe)?\s+plugin\s+(?:test|validate)`,
  ].join('|'),
)
/** Anything else from vendor/bin is a check too, except what deploys or starts something. */
const VENDOR = starts(String.raw`(?:\S*[\\/])?vendor[\\/]bin[\\/](?!(?:sail|dep|envoy)(?:\s|$))[\w-]+`)
const COMMIT = starts(GIT + 'commit')
const PUSH = starts(GIT + String.raw`push|(?:glab\s+mr|gh\s+pr)\s+create|jj\s+git\s+push|gt\s+submit`)

/** Asks for help, the version or a setup and checks nothing. */
const NO_CHECK = /\s(?:--help|-h|--version|--init|init)(?=\s|$)/
/** Trying it out or deleting a branch uploads no work. */
const NO_PUSH = /\s(?:--dry-run|--delete|-d|--help|-h)(?=\s|$)/
const NO_COMMIT = /\s(?:--dry-run|--help|-h)(?=\s|$)/

/** The shipping step one command stands for; null: none. */
export function stepOf(segment: string): 'check' | 'commit' | 'push' | null {
  if (COMMIT.test(segment)) {
    return NO_COMMIT.test(segment) ? null : 'commit'
  }
  if (PUSH.test(segment)) {
    return NO_PUSH.test(segment) ? null : 'push'
  }
  return (CHECK.test(segment) || VENDOR.test(segment)) && !NO_CHECK.test(segment) ? 'check' : null
}

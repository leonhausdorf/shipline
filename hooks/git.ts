// Where a commit opens in the browser, for the Git hosts people use. Pure functions without $.

export type Commit = {
  sha: string
  short: string
  /** Address of the commit on its host; null without a remote the band can turn into a web address. */
  url: string | null
  /** "GitHub", "GitLab", "Gitea" … or the host name. */
  host: string | null
}

type Host = { name: string; path: (base: string, sha: string) => string }

const DEFAULT: Host['path'] = (base, sha) => `${base}/commit/${sha}`

/** Known hosts by a part of their name. Self-hosted GitLab, Gitea and Forgejo are found by their usual names. */
const HOSTS: readonly (Host & { match: RegExp })[] = [
  { match: /(^|\.)github\.com$|github/i, name: 'GitHub', path: DEFAULT },
  { match: /gitlab/i, name: 'GitLab', path: (base, sha) => `${base}/-/commit/${sha}` },
  { match: /(^|\.)bitbucket\.org$/i, name: 'Bitbucket', path: (base, sha) => `${base}/commits/${sha}` },
  { match: /(^|\.)dev\.azure\.com$|\.visualstudio\.com$/i, name: 'Azure DevOps', path: DEFAULT },
  { match: /(^|\.)codeberg\.org$/i, name: 'Codeberg', path: DEFAULT },
  { match: /forgejo/i, name: 'Forgejo', path: DEFAULT },
  { match: /gitea/i, name: 'Gitea', path: DEFAULT },
  { match: /(^|\.)sr\.ht$/i, name: 'SourceHut', path: DEFAULT },
]

/**
 * Web address of a repository from its remote: SSH (`git@host:owner/repo.git`, `ssh://git@host:22/owner/repo`)
 * and HTTPS with or without user. Azure DevOps SSH remotes get their web form. Anything else: null.
 */
export function webOf(remote: string): { base: string; hostname: string } | null {
  const text = remote.trim().replace(/\.git$/, '').replace(/\/+$/, '')
  // Azure DevOps over SSH: git@ssh.dev.azure.com:v3/org/project/repo
  const azure = text.match(/^(?:ssh:\/\/)?git@ssh\.dev\.azure\.com(?::22)?[:/]v3\/([^/]+)\/([^/]+)\/([^/]+)$/i)
  if (azure !== null) {
    return { base: `https://dev.azure.com/${azure[1]}/${azure[2]}/_git/${azure[3]}`, hostname: 'dev.azure.com' }
  }
  const scp = text.match(/^[\w.-]+@([\w.-]+):(?!\/\/)(.+)$/)
  const url = text.match(/^(?:https?|ssh|git):\/\/(?:[^@/]+@)?([\w.-]+)(?::\d+)?\/(.+)$/i)
  const found = scp ?? url
  if (found === null) {
    return null
  }
  const hostname = found[1]!.toLowerCase()
  const path = found[2]!.replace(/^\/+/, '')
  return path === '' ? null : { base: `https://${hostname}/${path}`, hostname }
}

/** The commit with the address on its host and the host's name. */
export function commitOf(sha: string, remote: string | null): Commit {
  const web = remote === null ? null : webOf(remote)
  if (web === null) {
    return { sha, short: sha.slice(0, 7), url: null, host: null }
  }
  const host = HOSTS.find(one => one.match.test(web.hostname))
  return { sha, short: sha.slice(0, 7), url: (host?.path ?? DEFAULT)(web.base, sha), host: host?.name ?? web.hostname }
}

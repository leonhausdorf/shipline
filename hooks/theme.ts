// Colors in the light theme. Drawing is done for the dark one; the app embeds every Svg as an image,
// and there `prefers-color-scheme` says which theme it is currently showing.

/** Color in the dark theme and its counterpart on white: at least 4.5:1, also on a tinted fill. */
const ON_LIGHT: Record<string, string> = {
  '#b1bac4': '#57606a',
  '#58a6ff': '#0550ae',
  '#3fb950': '#116329',
  '#d29922': '#7d4e00',
  '#f85149': '#a40e26',
  '#f0885c': '#99401d',
  '#a371f7': '#6639ba',
  '#8b93f8': '#4c57b8',
  '#8b949e': '#6e7781',
  '#e2b203': '#9a6700',
  // Text on the property chips of the ticket preview.
  '#e6edf3': '#1f2328',
  // Check mark on the full progress circle.
  '#1c2128': '#ffffff',
}

/** The Svg with colors for both themes. */
export function themed(source: string): string {
  const rules = Object.entries(ON_LIGHT)
    .filter(([dark]) => source.includes(dark))
    .map(([dark, light]) => `[fill="${dark}"]{fill:${light}}[stroke="${dark}"]{stroke:${light}}`)
  return rules.length === 0 ? source : source.replace(/<\/svg>$/, `<style>@media (prefers-color-scheme:light){${rules.join('')}}</style></svg>`)
}

import { expect, test } from 'claude-code/testing'
import { PX, spacing } from './space'

test('every surface takes its distances from the one scale', () => {
  const desktop = spacing('desktop')
  const vscode = spacing('vscode')
  for (const step of ['tight', 'near', 'group', 'apart', 'section'] as const) {
    expect(Math.round(desktop.down[step] * 10 * 100) / 100).toBe(PX[step])
    expect(Math.round(vscode.down[step] * 18.2 * 100) / 100).toBe(PX[step])
  }
  // Named steps are px in every font, a number would follow the width of the font's "0".
  expect(desktop.across).toEqual({ near: 'xs', group: 'sm', apart: 'md' })
})

test('the terminal gets whole cells only', () => {
  const { across, down } = spacing('cli')
  for (const value of [...Object.values(across), ...Object.values(down)]) expect(Number.isInteger(value)).toBe(true)
})

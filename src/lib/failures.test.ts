import { describe, expect, it } from 'vitest'
import { causeOf, groupFailures, isCancelled, isFailure } from './failures'
import type { Deploy } from './types'

const d = (state: string, error_message: string | null): Deploy => ({
  id: Math.random().toString(36), site_id: 's', state, context: 'production', created_at: '2026-01-01T00:00:00Z', published_at: null,
  title: null, error_message, screenshot_url: null, branch: null, commit_ref: null, framework: null, deploy_ssl_url: null,
})

describe('failures', () => {
  it('does not count cancelled or skipped builds as failures', () => {
    expect(isCancelled(d('error', 'Canceled build due to no content change'))).toBe(true)
    expect(isFailure(d('error', 'Canceled build due to no content change'))).toBe(false)
    expect(isFailure(d('error', 'Skipped'))).toBe(false)
    expect(isFailure(d('error', 'Build script returned non-zero exit code: 2'))).toBe(true)
    expect(isFailure(d('ready', null))).toBe(false)
  })

  it('names the stage that failed before the generic exit code', () => {
    expect(causeOf("Failed during stage 'Install dependencies': dependency_installation script returned non-zero exit code: 1")).toBe('dependencies')
    expect(causeOf('Plugin "@netlify/plugin-lighthouse" failed')).toBe('plugin')
    expect(causeOf("Failed during stage 'building site': Failed to bundle functions")).toBe('functions')
    expect(causeOf("Deploy directory 'dist' does not exist")).toBe('missing_dir')
    expect(causeOf('Build exceeded the maximum allowed runtime')).toBe('timeout')
    expect(causeOf("Failed during stage 'building site': Build script returned non-zero exit code: 2")).toBe('build_command')
    expect(causeOf(null)).toBe('unrecorded')
    expect(causeOf('   ')).toBe('unrecorded')
    expect(causeOf('Something unexpected')).toBe('other')
  })

  it('groups real failures by cause, largest first', () => {
    const groups = groupFailures([
      d('error', 'Build script returned non-zero exit code: 2'),
      d('error', 'Build script returned non-zero exit code: 1'),
      d('error', "Deploy directory 'dist' does not exist"),
      d('error', 'Canceled build due to no content change'),
      d('ready', null),
    ])
    expect(groups.map((g) => [g.cause, g.count])).toEqual([['build_command', 2], ['missing_dir', 1]])
    expect(groups[0].example).toBe('Build script returned non-zero exit code: 2')
  })
})

/**
 * Fields we read from the Netlify deploy object. Verified on live objects 2026-12-07; the fields marked
 * "live" exist on the API response but are missing from swagger.yml.
 */
export interface Deploy {
  id: string
  site_id: string
  state: string
  context: string
  created_at: string
  published_at: string | null
  title: string | null
  error_message: string | null
  screenshot_url: string | null
  branch: string | null
  commit_ref: string | null
  framework: string | null
  deploy_ssl_url: string | null
  user_id?: string | null
  /** live: build duration in whole seconds */
  deploy_time?: number | null
  /** live: git committer name for git-triggered builds */
  committer?: string | null
  /** live: set when a Netlify Agent Runner made the deploy */
  agent_runner_id?: string | null
  /** live: 'cli', 'github', 'gitlab', 'api', … */
  deploy_source?: string | null
  /** live: the commit message, when title is empty */
  commit_message?: string | null
  /** live: permanent URL of this exact deploy */
  links?: { permalink?: string | null } | null
}

export interface Site {
  id: string
  name: string
  url: string | null
  ssl_url: string | null
  screenshot_url: string | null
  updated_at: string
  created_at: string
  account_slug: string | null
  account_name: string | null
  /** Days Netlify keeps this site's deploys before deleting them (the published and latest-per-branch deploys stay). */
  deploy_retention_in_days?: number | null
}

export interface Account {
  id: string
  name: string
  slug: string
  type_name: string | null
}

/** live: team member; `user_id` (not `id`) is what deploys reference. */
export interface Member {
  id: string
  user_id: string | null
  full_name: string | null
  role: string | null
}

export type TitleLabel = 'feature' | 'fix' | 'content' | 'chore' | 'dependency' | 'revert' | 'merge' | 'other'

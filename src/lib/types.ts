/** Fields we read from the Netlify deploy object (swagger `deploy`, verified 2026-12-07). */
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
}

export interface Account {
  id: string
  name: string
  slug: string
  type_name: string | null
}

export type TitleLabel = 'feature' | 'fix' | 'content' | 'chore' | 'dependency' | 'revert' | 'merge' | 'other'

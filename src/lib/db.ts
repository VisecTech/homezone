import 'server-only'
import postgres from 'postgres'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')

// One small pool for the whole app; the planner is a handful of families.
export const sql = postgres(url, { max: 5, idle_timeout: 30, connect_timeout: 5 })

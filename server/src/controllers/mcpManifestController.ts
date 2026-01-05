import { z } from 'zod'
import { HttpError } from '../lib/httpErrors.js'

const toolSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().default(''),
})

const manifestSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().default(''),
  tools: z.array(toolSchema).optional().default([]),
  baseUrl: z.string().url().optional(),
})

export type McpManifest = z.infer<typeof manifestSchema>

export async function fetchAndValidateManifest(manifestUrl: string): Promise<McpManifest> {
  let url: URL
  try {
    url = new URL(manifestUrl)
  } catch {
    throw new HttpError(400, 'INVALID_MANIFEST_URL', 'Invalid manifestUrl')
  }

  const resp = await fetch(url, {
    headers: {
      accept: 'application/json,text/plain;q=0.9,*/*;q=0.8',
    },
  })

  if (!resp.ok) {
    throw new HttpError(400, 'MANIFEST_FETCH_FAILED', `Failed to fetch manifest (${resp.status})`)
  }

  let json: unknown
  try {
    json = await resp.json()
  } catch {
    throw new HttpError(400, 'MANIFEST_INVALID_JSON', 'Manifest is not valid JSON')
  }

  try {
    return manifestSchema.parse(json)
  } catch {
    throw new HttpError(400, 'MANIFEST_INVALID_SCHEMA', 'Manifest JSON missing required fields (name/tools)')
  }
}

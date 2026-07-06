import { NextRequest, NextResponse } from 'next/server'
import { adminAuthCheck } from '@/lib/admin-auth'
import { buildPreview, findDuplicate, resolveQid } from '@/lib/admin/wikidata-import'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const { error } = await adminAuthCheck()
  if (error) return error

  try {
    const body = await req.json()
    const kind = body.kind === 'diocese' ? 'diocese' : 'bishop'
    const input = typeof body.input === 'string' ? body.input : ''
    const { qid, wikipediaUrl } = await resolveQid(input)
    const duplicate = await findDuplicate(kind, qid)

    if (duplicate && !body.force) {
      return NextResponse.json({ qid, duplicate })
    }

    const preview = await buildPreview(kind, qid, wikipediaUrl)
    return NextResponse.json({ qid, duplicate, preview })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Import preview failed' },
      { status: 400 },
    )
  }
}

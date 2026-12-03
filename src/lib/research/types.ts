// Shape of DataReview.suggestedData.research — written by research.ts, edited
// in the review panel, applied by reviewApply.ts. Client-safe (no server imports).

export interface FixUpdate {
  /** Assignment being changed */
  entityId: string
  /** Human label for the assignment, e.g. "Auxiliary of New York (2001–present)" */
  label: string
  field: 'isCurrent' | 'endDate' | 'endReason' | 'startDate' | 'installedDate' | 'titularSee' | 'titularArchbishop'
  from: string | null
  to: string
  include: boolean
}

/** A Reference see to create (or reuse, by CH code) for an assignment outside the covered US sees. */
export interface FixNewSee {
  name: string
  seeType: 'VATICAN_ENTITY' | 'NUNCIATURE' | 'DIOCESE' | 'ARCHDIOCESE' | 'EPARCHY' | 'ARCHEPARCHY' | 'TERRITORIAL_PRELATURE' | 'APOSTOLIC_VICARIATE'
  /** Catholic-Hierarchy code, e.g. "dxbis" — makes the see reusable across bishops */
  chCode: string
}

export interface FixCreateAssignment {
  label: string
  personId: string
  /** Existing see, or '' when newSee is set */
  seeId: string
  seeName: string
  newSee?: FixNewSee
  role: string
  titleOverride?: string | null
  startDate: string
  startReason: string
  installedDate?: string | null
  endDate?: string | null
  endReason?: string | null
  titularSee?: string | null
  titularArchbishop?: boolean
  isCurrent: boolean
  include: boolean
}

export interface ReviewFix {
  updates: FixUpdate[]
  creates: FixCreateAssignment[]
}

/** sourceId of the per-bishop career-history reviews filed by scripts/import-career-history.ts */
export const CAREER_HISTORY_CHECK = 'career-history'

export interface ResearchEvidence {
  source: 'catholic-hierarchy' | 'wikidata'
  url: string
  /** Relevant lines from the source, already formatted for display */
  lines: string[]
  error?: string
}

export interface ReviewResearch {
  researchedAt: string
  confidence: 'HIGH' | 'MEDIUM' | 'LOW'
  /** One or two plain sentences: what the sources say and what the fix does */
  summary: string
  evidence: ResearchEvidence[]
  fix: ReviewFix | null
  /** Set once the fix has been applied by approving the review */
  appliedAt?: string
}

export function getResearch(suggestedData: unknown): ReviewResearch | null {
  if (!suggestedData || typeof suggestedData !== 'object' || !('research' in suggestedData)) return null
  return (suggestedData as { research: ReviewResearch }).research ?? null
}

export const END_REASONS = ['retired', 'resigned', 'died', 'transferred', 'appointed_elsewhere', 'succeeded', 'removed', 'other'] as const

// Shape of DataReview.suggestedData.research — written by research.ts, edited
// in the review panel, applied by reviewApply.ts. Client-safe (no server imports).

export interface FixUpdate {
  /** Assignment being changed */
  entityId: string
  /** Human label for the assignment, e.g. "Auxiliary of New York (2001–present)" */
  label: string
  field: 'isCurrent' | 'endDate' | 'endReason'
  from: string | null
  to: string
  include: boolean
}

export interface FixCreateAssignment {
  label: string
  personId: string
  seeId: string
  seeName: string
  role: string
  startDate: string
  startReason: string
  isCurrent: boolean
  include: boolean
}

export interface ReviewFix {
  updates: FixUpdate[]
  creates: FixCreateAssignment[]
}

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

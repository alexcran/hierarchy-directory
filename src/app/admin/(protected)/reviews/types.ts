export interface ReviewRow {
  id: string
  reviewType: 'FIELD_DISCREPANCY' | 'MISSING_DATA' | 'RELATIONSHIP_DISCREPANCY' | 'SUGGESTED_NEW_ENTITY' | 'DATA_INTEGRITY'
  entityType: 'PERSON' | 'SEE' | 'ASSIGNMENT'
  entityId: string | null
  entityName: string | null
  entityHref: string | null
  /** Bishop whose record this review concerns, for the inline record editor */
  entityPersonId: string | null
  field: string | null
  currentValue: string | null
  suggestedValue: string | null
  suggestedData: unknown
  source: string
  sourceUrl: string | null
  sourceId: string | null
  confidence: 'HIGH' | 'MEDIUM' | 'LOW'
  agentNotes: string
  batchId: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'DEFERRED'
  reviewerNotes: string | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ReviewsListResponse {
  reviews: ReviewRow[]
  total: number
  page: number
  pageSize: number
  pendingCount: number
}

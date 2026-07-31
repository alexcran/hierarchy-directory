'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { BishopPortrait } from '@/components/bishop/BishopPortrait'
import { CrmListPanelLayout } from '@/components/admin/CrmListPanelLayout'
import { useSelectedParam } from '@/hooks/useSelectedParam'
import { BishopDetailPanel } from './BishopDetailPanel'

type Rank = 'Cardinal' | 'Archbishop' | 'Bishop'

export interface BishopRow {
  id: string
  slug: string
  displayName: string
  rank: Rank
  verificationStatus: string
  scope: string
  portraitUrl: string | null
  currentSee: string | null
  currentRole: string | null
  updatedAt: string
}

const RANK_STYLE: Record<Rank, string> = {
  Cardinal:   'bg-red-50 text-red-700',
  Archbishop: 'bg-green-50 text-green-700',
  Bishop:     'bg-green-50 text-green-700',
}

const VERIFICATION_DOT: Record<string, string> = {
  UNVERIFIED: 'bg-red-600',
  PARTIALLY_VERIFIED: 'bg-amber-600',
  VERIFIED: 'bg-green-600',
}

const VERIFICATION_LABEL: Record<string, string> = {
  UNVERIFIED: 'Unverified',
  PARTIALLY_VERIFIED: 'Partially Verified',
  VERIFIED: 'Verified',
}

const selectClass = 'px-3 py-1.5 text-sm font-body border border-border rounded-lg bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-burgundy/30 focus:border-burgundy transition-colors'

function rankColor(rank: Rank): string {
  return rank === 'Cardinal' ? '#C41E3A' : '#007A00'
}

function roleLabel(role: string | null) {
  if (!role) return '—'
  return role.charAt(0).toUpperCase() + role.slice(1)
}

export function BishopListClient({ bishops }: { bishops: BishopRow[] }) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('')
  const [verification, setVerification] = useState('')
  const [rank, setRank] = useState('')
  const { selected, setSelected } = useSelectedParam()

  const filtered = bishops.filter((b) => {
    if (query.trim() && !b.displayName.toLowerCase().includes(query.toLowerCase())) return false
    if (scope && b.scope !== scope) return false
    if (verification && b.verificationStatus !== verification) return false
    if (rank && b.rank !== rank) return false
    return true
  })

  const list = (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          placeholder="Search by name…"
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="w-full max-w-sm px-3 py-2 text-sm font-body border border-border rounded-lg bg-white text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-burgundy/30 focus:border-burgundy transition-colors"
        />
        <select value={scope} onChange={(e) => setScope(e.target.value)} className={selectClass}>
          <option value="">All scope</option>
          <option value="COVERED">Covered</option>
          <option value="REFERENCE">Reference</option>
        </select>
        <select value={verification} onChange={(e) => setVerification(e.target.value)} className={selectClass}>
          <option value="">All verification</option>
          <option value="UNVERIFIED">Unverified</option>
          <option value="PARTIALLY_VERIFIED">Partially Verified</option>
          <option value="VERIFIED">Verified</option>
        </select>
        <select value={rank} onChange={(e) => setRank(e.target.value)} className={selectClass}>
          <option value="">All ranks</option>
          <option value="Cardinal">Cardinal</option>
          <option value="Archbishop">Archbishop</option>
          <option value="Bishop">Bishop</option>
        </select>
      </div>

      <div className="bg-white border border-border rounded-xl overflow-hidden">
        <table className="w-full text-sm font-body">
          <thead>
            <tr className="border-b border-border bg-surface">
              <th className="px-4 py-3 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wide w-10"></th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wide">Name</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wide">Rank</th>
              <th className="px-2 py-3 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wide" title="Verification status">Verified</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wide">Current See</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wide">Role</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-text-tertiary uppercase tracking-wide">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map(b => (
              <tr key={b.id} className={`hover:bg-surface transition-colors ${selected === b.id ? 'bg-burgundy/5' : ''}`}>
                {/* Portrait */}
                <td className="px-4 py-2">
                  <BishopPortrait
                    src={b.portraitUrl}
                    name={b.displayName}
                    width={32}
                    height={32}
                    rankColor={rankColor(b.rank)}
                    barHeight={4}
                  />
                </td>

                {/* Name */}
                <td className="px-4 py-2">
                  <button
                    onClick={() => setSelected(b.id)}
                    className="text-text-primary font-medium hover:text-burgundy hover:underline text-left"
                  >
                    {b.displayName}
                  </button>
                </td>

                {/* Rank */}
                <td className="px-4 py-2">
                  <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-md ${RANK_STYLE[b.rank]}`}>
                    {b.rank}
                  </span>
                </td>

                {/* Verification status */}
                <td className="px-2 py-2">
                  <span
                    className={`inline-block w-2.5 h-2.5 rounded-full ${VERIFICATION_DOT[b.verificationStatus] ?? 'bg-text-tertiary'}`}
                    title={VERIFICATION_LABEL[b.verificationStatus] ?? b.verificationStatus}
                  />
                </td>

                {/* See */}
                <td className="px-4 py-2 text-text-secondary">{b.currentSee ?? '—'}</td>

                {/* Role */}
                <td className="px-4 py-2 text-text-secondary">{roleLabel(b.currentRole)}</td>

                {/* Updated */}
                <td className="px-4 py-2 text-text-tertiary text-xs">
                  {new Date(b.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </td>
              </tr>
            ))}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-text-tertiary">
                  No bishops match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs text-text-tertiary font-body">
        {filtered.length} of {bishops.length} bishops
        {bishops.filter(b => !b.portraitUrl).length > 0 && (
          <> · <span className="text-amber-600">{bishops.filter(b => !b.portraitUrl).length} missing portraits</span></>
        )}
      </p>
    </div>
  )

  const panel = selected ? (
    <BishopDetailPanel personId={selected} onClose={() => setSelected(null)} onChanged={() => router.refresh()} />
  ) : null

  return <CrmListPanelLayout list={list} panel={panel} onClose={() => setSelected(null)} />
}

import Link from 'next/link'

interface NamedIssue {
  id: string
  name: string
}

interface NamedIssueWithDetail extends NamedIssue {
  detail: string
}

export interface QualityReportData {
  duplicateAssignments: NamedIssueWithDetail[]
  duplicateOrdinaries: NamedIssueWithDetail[]
  missingPortraits: NamedIssue[]
  missingCredits: NamedIssue[]
  missingOrdinary: NamedIssue[]
}

function QualitySection({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-border rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-border flex items-center justify-between">
        <h2 className="font-body text-sm font-semibold text-text-primary">{title}</h2>
        <span className="font-body text-xs font-semibold text-text-secondary bg-surface border border-border rounded-full px-2.5 py-1">
          {count}
        </span>
      </div>
      {children}
    </section>
  )
}

function EmptyState() {
  return <p className="px-6 py-5 font-body text-sm text-text-tertiary">No issues found.</p>
}

// Moved from the old /admin/quality page — same 5 reports, unchanged, now a sub-view of Reviews.
export function DataQualityReports({ data }: { data: QualityReportData }) {
  return (
    <div className="space-y-6">
      <QualitySection title="People With Multiple Current Assignments" count={data.duplicateAssignments.length}>
        {data.duplicateAssignments.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="divide-y divide-border">
            {data.duplicateAssignments.map((item) => (
              <li key={item.id} className="px-6 py-4">
                <Link href={`/admin/bishops/${item.id}`} className="font-body text-sm font-semibold text-burgundy hover:underline">
                  {item.name}
                </Link>
                <p className="font-body text-xs text-text-tertiary mt-1">{item.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </QualitySection>

      <QualitySection title="Sees With Multiple Current Ordinaries" count={data.duplicateOrdinaries.length}>
        {data.duplicateOrdinaries.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="divide-y divide-border">
            {data.duplicateOrdinaries.map((item) => (
              <li key={item.id} className="px-6 py-4">
                <Link href={`/admin/dioceses/${item.id}`} className="font-body text-sm font-semibold text-burgundy hover:underline">
                  {item.name}
                </Link>
                <p className="font-body text-xs text-text-tertiary mt-1">{item.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </QualitySection>

      <QualitySection title="Missing Portraits" count={data.missingPortraits.length}>
        {data.missingPortraits.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="divide-y divide-border">
            {data.missingPortraits.map((item) => (
              <li key={item.id} className="px-6 py-3">
                <Link href={`/admin/bishops/${item.id}`} className="font-body text-sm text-burgundy hover:underline">
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QualitySection>

      <QualitySection title="Missing Portrait Credits" count={data.missingCredits.length}>
        {data.missingCredits.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="divide-y divide-border">
            {data.missingCredits.map((item) => (
              <li key={item.id} className="px-6 py-3">
                <Link href={`/admin/bishops/${item.id}`} className="font-body text-sm text-burgundy hover:underline">
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QualitySection>

      <QualitySection title="Missing Current Ordinary" count={data.missingOrdinary.length}>
        {data.missingOrdinary.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="divide-y divide-border">
            {data.missingOrdinary.map((item) => (
              <li key={item.id} className="px-6 py-3">
                <Link href={`/admin/dioceses/${item.id}`} className="font-body text-sm text-burgundy hover:underline">
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QualitySection>
    </div>
  )
}

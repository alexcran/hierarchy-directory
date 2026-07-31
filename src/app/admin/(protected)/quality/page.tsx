import { redirect } from 'next/navigation'

// The Quality page was renamed to Reviews and restructured — its reports now
// live under the "Data Quality Reports" sub-view of /admin/reviews.
export default function AdminQualityPage() {
  redirect('/admin/reviews?view=quality')
}

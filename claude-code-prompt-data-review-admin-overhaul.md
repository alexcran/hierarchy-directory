# Claude Code Prompt: Data Review System + Admin UI Overhaul

## Context

This is a Next.js 14 app (TypeScript, Prisma, PostgreSQL via Supabase, Tailwind CSS) — a visual directory of Catholic bishops and dioceses. The admin panel currently lives at `/admin` with horizontal tabs: Dashboard, Bishops, Dioceses, Quality, Import, Settings.

**Current state of the admin (from screenshots):**

- **Dashboard:** Summary cards (Total Bishops: 1251, Total Dioceses: 198, Portraits Uploaded: 423, Missing Portraits: 828) and a Recent Activity list. The Recent Activity badges all say "Bishop" regardless of actual rank — this needs to be fixed to show Cardinal/Archbishop/Bishop.
- **Bishops list:** Table with avatar, Name, Rank, Current See, Role, Updated columns. Most records show "Bishop" as rank and dashes for Current See and Role — reflecting unverified imported data. Has search and an "Add New Bishop" button.
- **Bishop edit page (the main pain point):** Everything is stacked vertically in one endless scroll. The sections from top to bottom are: Name (first/middle/last/suffix/religious order/style of address), Biography (birth date, death date, laicized date, laicization reason, place of birth, episcopal motto), External Links (Catholic-Hierarchy ID, Wikidata ID, Wikipedia URL, Diocesan Bio URL), Save Changes button, Portrait (image upload/replace/delete with photo credit), Cardinalate toggle, Assignments (multiple editable cards stacked vertically), Priesthood Ordination, Episcopal Consecration, Education, Vatican Events. A single edit — like fixing a consecration date — requires scrolling past the entire page to find that section.

This prompt has three parts:
1. **Schema additions** for a new data review/audit system and record classification fields
2. **Admin UI overhaul** to make the bishop edit page tabbed and add a Data Review admin interface
3. **Fix existing admin issues** (rank badges, data display)

Read the existing Prisma schema, admin pages, and admin API routes before making any changes. Understand the current structure first.

---

## Part 1: Prisma Schema Changes

### New Enums

Add the following enums to `prisma/schema.prisma`:

```prisma
enum VerificationStatus {
  UNVERIFIED
  PARTIALLY_VERIFIED
  VERIFIED
}

enum EntityScope {
  COVERED
  REFERENCE
}

enum SeeType {
  DIOCESE
  ARCHDIOCESE
  EPARCHY
  ARCHEPARCHY
  MILITARY_ORDINARIATE
  PERSONAL_ORDINARIATE
  TERRITORIAL_PRELATURE
  APOSTOLIC_VICARIATE
  NUNCIATURE
  VATICAN_ENTITY
  TITULAR_SEE
  HOLY_SEE
}

enum ReviewType {
  FIELD_DISCREPANCY
  MISSING_DATA
  RELATIONSHIP_DISCREPANCY
  SUGGESTED_NEW_ENTITY
  DATA_INTEGRITY
}

enum ReviewEntityType {
  PERSON
  SEE
  ASSIGNMENT
}

enum ReviewConfidence {
  HIGH
  MEDIUM
  LOW
}

enum ReviewStatus {
  PENDING
  APPROVED
  REJECTED
  DEFERRED
}
```

### Modify Person model

Add these fields to the existing `Person` model:

```prisma
verificationStatus  VerificationStatus  @default(UNVERIFIED)
scope               EntityScope         @default(COVERED)
```

### Modify See model

Add these fields to the existing `See` model:

```prisma
verificationStatus  VerificationStatus  @default(UNVERIFIED)
scope               EntityScope         @default(COVERED)
seeType             SeeType             @default(DIOCESE)
```

### New DataReview model

```prisma
model DataReview {
  id              String            @id @default(uuid())

  // What kind of review
  reviewType      ReviewType
  
  // What entity this concerns
  entityType      ReviewEntityType
  entityId        String?           // null for SUGGESTED_NEW_ENTITY
  
  // The specific finding
  field           String?           // e.g. "startDate", "role", "name"
  currentValue    String?           // what's in the DB now
  suggestedValue  String?           // what the source says
  
  // For new entity suggestions
  suggestedData   Json?             // full proposed record as JSON
  
  // Provenance
  source          String            // "wikidata", "catholic-hierarchy", "integrity-audit"
  sourceUrl       String?           // direct link to the source record
  sourceId        String?           // Q-number, CH.org ID, etc.
  
  // Agent reasoning
  confidence      ReviewConfidence
  agentNotes      String            @db.Text
  
  // Batch grouping — related items share the same batchId
  batchId         String?
  
  // Human review
  status          ReviewStatus      @default(PENDING)
  reviewerNotes   String?           @db.Text
  reviewedAt      DateTime?
  
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  @@index([status])
  @@index([entityType, entityId])
  @@index([batchId])
  @@index([confidence])
}
```

### Migration Strategy

After adding the schema changes, create and run the migration. Then run a seed/migration script that:

1. **Sets `seeType` on existing See records.** Look at the existing data to determine type. The `See` model likely has a `type` or `metropolitanId` or role-based hints. At minimum:
   - Any See that is a metropolitan (has suffragans or is referenced as a province seat) should be `ARCHDIOCESE`
   - The Archdiocese for the Military Services → `MILITARY_ORDINARIATE`
   - The Personal Ordinariate of the Chair of St. Peter → `PERSONAL_ORDINARIATE`
   - Everything else defaults to `DIOCESE`
   - Check for any existing `type` or `seeType` field that might already classify these — if so, map from that

2. **All existing Person records** get `verificationStatus: UNVERIFIED`, `scope: COVERED` (they're all US bishops from the original import).

3. **All existing See records** get `verificationStatus: UNVERIFIED`, `scope: COVERED`.

Do NOT hardcode IDs. Query by name or existing type fields to identify special cases like the Military Ordinariate.

### Title Generation Mapping

The existing logic generates titles like "Diocese of Yakima" / "Bishop of Yakima" from a See's place name and type. This pattern must continue working for existing types AND extend to cover the new `SeeType` values. Find the existing title generation logic (likely in a utility function or in the display layer) and update it with this mapping:

```
DIOCESE         → "Diocese of {name}"       → "Bishop of {name}"
ARCHDIOCESE     → "Archdiocese of {name}"   → "Archbishop of {name}"
EPARCHY         → "Eparchy of {name}"       → "Bishop of {name}"
ARCHEPARCHY     → "Archeparchy of {name}"   → "Archbishop of {name}"
MILITARY_ORDINARIATE → use full stored name  → use role or titleOverride
PERSONAL_ORDINARIATE → use full stored name  → "Ordinary" or titleOverride
TERRITORIAL_PRELATURE → "Prelature of {name}" → "Prelate of {name}"
APOSTOLIC_VICARIATE → "Apostolic Vicariate of {name}" → "Vicar Apostolic of {name}"
NUNCIATURE      → "Apostolic Nunciature to {name}" → title from Assignment.role
VATICAN_ENTITY  → use full stored name      → title from Assignment.role
TITULAR_SEE     → "Titular See of {name}"   → no automatic bishop title
HOLY_SEE        → "Holy See" (hardcoded)    → title from Assignment.role or titleOverride
```

**Key rules:**
- For `DIOCESE`, `ARCHDIOCESE`, `EPARCHY`, `ARCHEPARCHY`, `TERRITORIAL_PRELATURE`, and `APOSTOLIC_VICARIATE`: the "of {name}" pattern applies. The See record stores just the place name (e.g., "Yakima", "New York").
- For `MILITARY_ORDINARIATE` and `PERSONAL_ORDINARIATE`: the See record stores the full institutional name (e.g., "Archdiocese for the Military Services, USA" or "Personal Ordinariate of the Chair of Saint Peter") because these don't follow the "[type] of [place]" pattern. Title generation should use the stored name directly, not prepend a type prefix.
- For `NUNCIATURE` and `VATICAN_ENTITY`: the See record stores the entity name (e.g., "United States" for a nunciature, "Dicastery for Bishops" for a Vatican entity). The person's title comes from the `role` field on their Assignment (e.g., "Apostolic Nuncio", "Prefect"), NOT from the See type. If `titleOverride` is set on the Assignment, use that instead.
- For `HOLY_SEE`: there is only one. Title comes from Assignment role / titleOverride.
- For `TITULAR_SEE`: these exist as assignment targets for auxiliary bishops. The titular see assignment doesn't generate a display title — the auxiliary's title comes from their primary diocesan assignment.
- **Fallback rule:** if `titleOverride` is set on an Assignment, it always takes precedence over any generated title. This is the escape hatch for edge cases not covered by the mapping.

Search the entire codebase for anywhere See type/name is used to generate display titles — this includes bishop profile pages, diocese pages, assignment cards, the PDF directory builder, search results, and the admin panel. All of these must respect the new mapping. Create a single utility function for this (or extend the existing one) so there's one source of truth.

---

## Part 2: Admin API Routes

### DataReview CRUD — `src/app/api/admin/reviews/route.ts`

**GET** — List reviews with filtering:
- Query params: `status` (default: PENDING), `reviewType`, `entityType`, `confidence`, `source`, `batchId`, `page`, `pageSize` (default 25)
- Return reviews sorted by confidence DESC (HIGH first), then createdAt DESC
- Include count of total pending reviews for badge display
- For reviews with an `entityId`, include the entity's name (Person name or See name) via a join or separate lookup

**POST** — Create a review (used by the audit agent later):
- Accept the full DataReview shape minus id/timestamps/status
- Validate required fields based on reviewType

### DataReview actions — `src/app/api/admin/reviews/[id]/route.ts`

**PATCH** — Update review status:
- Accept `status`, `reviewerNotes`
- Set `reviewedAt` to now when status changes from PENDING
- When status is `APPROVED`:
  - For `FIELD_DISCREPANCY` and `MISSING_DATA`: apply the `suggestedValue` to the target entity's field automatically. Use Prisma to update the entity identified by `entityType` + `entityId` + `field`. After applying, update the entity's `verificationStatus` to `PARTIALLY_VERIFIED`.
  - For `SUGGESTED_NEW_ENTITY`: create the new entity from `suggestedData` JSON with `scope: REFERENCE` and `verificationStatus: UNVERIFIED`. Store the new entity's ID back in `entityId`.
  - For `RELATIONSHIP_DISCREPANCY` and `DATA_INTEGRITY`: these require manual intervention — just mark as approved, don't auto-apply.

### Batch actions — `src/app/api/admin/reviews/batch/route.ts`

**PATCH** — Approve or reject an entire batch:
- Accept `batchId`, `status`, `reviewerNotes`
- Apply the status change to all reviews sharing that `batchId`
- If approving, apply individual changes in order (create See before creating Assignment that references it)

---

## Part 3: Admin UI Overhaul

### 3A: Bishops Admin — CRM-Style List + Detail Panel

Replace the current bishops list page + separate edit page with a CRM-style layout: a list on the left, a detail/edit panel that slides in from the right when you click a name. No page navigation for routine edits. This is the primary editing interface — it should feel fast and dense.

**Left side: Bishops list**
- Keep the existing table structure: avatar, Name, Rank, Current See, Role, Updated
- Fix Rank column to show actual rank (Cardinal/Archbishop/Bishop) with proper color
- Add a Verification Status column — colored dot (red/yellow/green for Unverified/Partially Verified/Verified)
- Add filter dropdowns above the table: Scope (All/Covered/Reference), Verification Status (All/Unverified/Partially Verified/Verified), Rank (All/Cardinal/Archbishop/Bishop)
- Keep the existing search field
- Clicking a row opens the detail panel on the right. The selected row should be highlighted. The list stays visible and scrollable behind the panel (panel overlays or pushes the list narrower — whichever works better with the existing layout constraints).

**Right side: Detail/Edit panel**
This panel should show as much as possible without scrolling for a typical record, but will scroll for bishops with many assignments. Prioritize assignments since those are the most frequently edited.

**Panel header (sticky at top of panel):**
- Portrait thumbnail (~50px), bishop's full display name with title, rank badge
- Verification status dropdown (editable inline)
- Scope dropdown (editable inline)
- "View on site →" and "Full record →" links
- Close button (X)

**Section 1: Identity (compact, inline-editable)**
Each field is a single row: label on the left, value on the right, pencil icon to edit inline. Clicking the pencil turns that row into an input field with save/cancel. This is the CRM pattern — no separate edit mode for the whole section.
- Name (first, middle, last, suffix)
- Birth date · Place of birth
- Date of death (only if applicable)
- Religious order
- Episcopal motto
- Style of address
- External links: Catholic-Hierarchy ID, Wikidata ID, Wikipedia URL

Keep this section compact. These fields don't change often — they just need to be visible and quickly correctable.

**Section 2: Assignments (the primary editing surface)**
This gets the most space in the panel. Each assignment is a compact editable card:
- **One-line summary when collapsed:** Role badge + See name + date range (e.g., "Archbishop · Denver · 2012–present"). Current assignments get a burgundy left border.
- **Expanded view on click:** See (searchable dropdown), Role (dropdown), Start Date | Installed Date | End Date on one row, Start Reason | End Reason on one row, Appointing Pope, isCurrent toggle. Save / Delete buttons. A "Retire" quick-action button on current assignments.
- Cards are sorted: current assignments first, then by startDate descending
- "+ Add Assignment" button at the top of the section

The collapsed state is key — for a bishop with 3 assignments, you should see all three summaries without scrolling, and expand only the one you're editing.

**Section 3: Sacraments (compact summary with expand)**
Show as a compact summary block:
- Ordained priest: June 29, 1975 · [Edit]
- Ordained bishop: January 6, 1995 · by Most Rev. Harry J. Flynn · [Edit]
- Created cardinal: November 20, 2010 · [Edit] (only if applicable)

Clicking [Edit] on any line expands it into the full editable form for that sacrament (date, location, ordaining/consecrating bishop, co-consecrators). This keeps the panel compact when you're not editing sacraments but gives full access when you need it.

**Section 4: Education & Events (collapsed by default)**
- Collapsible "Education" section with add/edit/delete
- Collapsible "Vatican Events" section with add/edit/delete
- These are rarely edited, so they stay out of the way.

**Panel footer:**
- "Full record →" link that opens a dedicated full page for this bishop (for complex edits, bulk operations, or timeline preview). This full page can use tabs or collapsible sections — it's the escape hatch for the 20% of edits that don't fit the panel.

**Panel behavior:**
- Opens from the right, takes up roughly 50-60% of the viewport width. The list compresses or the panel overlays it.
- Stays open as you scroll the list — clicking a different name in the list swaps the panel content without closing/reopening.
- Unsaved changes: if you've edited a field and click a different bishop without saving, show a confirmation dialog.
- Panel state (which bishop is open) should persist in the URL as a query param (e.g., `?selected=uuid`) so refreshing keeps the same bishop open.

### 3B: Full Record Page (escape hatch)

The "Full record →" link from the panel opens a dedicated page at `/admin/bishops/[id]`. This page uses **collapsible sections with a sticky jump nav** — each section (Identity, Portrait, Assignments, Sacraments, Education, Vatican Events) is collapsible, and a small horizontal nav below the bishop's name header lets you jump to any section. Multiple sections can be open simultaneously for cross-referencing. This page has all the same editing capabilities as the panel but with more space for complex operations.

### 3C: Diocese Edit Page — Same Panel Pattern

Apply the same CRM pattern to the Dioceses admin tab. List on the left, detail panel on the right when you click a diocese. Panel shows:
- Header: diocese name, see type badge, coat of arms thumbnail, verification status, scope
- Identity fields (inline-editable): name, Latin name, province, location, see type, external IDs
- Current Leadership section: current assignments to this See, each as a compact card
- Historical Leadership: past assignments, collapsed by default
- Statistics & Events: collapsed by default
- "Full record →" link for the dedicated page

### 3C: Admin Nav — Rename Quality Tab to Reviews

The admin nav currently has: Dashboard, Bishops, Dioceses, Quality, Import, Settings. **Rename "Quality" to "Reviews"** and restructure the page. The existing Quality page has useful data quality reports: "People With Multiple Current Assignments", "Missing Portraits", "Missing Portrait Credits", "Missing Current Residency". **Keep these reports** — move them into a "Data Quality" sub-section within the Reviews page, accessible via a toggle or secondary tabs at the top of the page: "Pending Reviews" (default) | "Data Quality Reports". The Data Quality Reports view preserves the existing audit lists. The Pending Reviews view is the new DataReview interface described below. Show a badge count of pending reviews next to "Reviews" in the nav (query count of DataReview where status = PENDING).

### 3D: Data Reviews Admin Page — `src/app/admin/reviews/page.tsx`

This uses the same CRM pattern: list of reviews on the left, detail panel on the right.

**Left side: Review list**

**Filter bar** at the top:
- Status filter: Pending (default) / Approved / Rejected / Deferred / All
- Type filter: All / Field Discrepancy / Missing Data / Relationship / New Entity / Integrity
- Confidence filter: All / High / Medium / Low
- Source filter: All / Wikidata / Catholic-Hierarchy / Integrity Audit

**List items** — each row shows:
- Confidence dot (green/yellow/red)
- Entity name + entity type badge (Person/See/Assignment)
- One-line summary of the finding (e.g., "startDate: 1998-03-15 → 1998-03-19")
- Source label
- Batch indicator if part of a group

Clicking a row opens the detail in the right panel.

**Right side: Review detail panel**

- Entity name linked to the bishop/diocese admin panel
- Review type badge, confidence badge, source with link
- The finding: current value vs. suggested value, displayed clearly (old → new with strikethrough/highlight)
- Agent's reasoning (agentNotes)
- For SUGGESTED_NEW_ENTITY: rendered preview of the proposed record from suggestedData
- Reviewer notes textarea
- Action buttons: Approve / Reject / Defer (prominent, at bottom of panel)
- For batched items: show all items in the batch within the same panel, with a single Approve All / Reject All at the bottom and individual override buttons per item

This layout lets you burn through reviews fast: scan the list, click, read the finding, approve or reject, next.

### 3E: Admin Dashboard Updates

On the admin dashboard, add a "Pending Reviews" summary card:
- Count of pending reviews by confidence level
- Count by review type
- "View all" link to the reviews page
- This replaces nothing — add it alongside the existing Recent Activity section

Also add a "Data Quality" summary card:
- Count of Person records by verification status (Unverified / Partially Verified / Verified) — show as a simple bar or three numbers
- Same for See records
- This gives a quick sense of overall data health

---

## Part 4: Fix Existing Admin Issues

### 4A: Dashboard Rank Badges

The Recent Activity list on the Dashboard shows "Bishop" for every entry regardless of actual rank. Fix this to show the correct rank: "Cardinal" (scarlet badge #C41E3A), "Archbishop" (green badge #007A00), or "Bishop" (green badge #007A00). Determine rank from the person's cardinalate record (if exists → Cardinal) and their current assignment role (if archbishop/archbishop-emeritus → Archbishop, otherwise → Bishop). Use the canonical `bishopDisplay.ts` utility if it provides rank determination, or use the same logic it uses.

### 4B: Bishops Admin List Improvements

The current bishops list shows mostly dashes for Current See and Role. This is partly a data quality issue, but also make sure the query is correctly pulling the current assignment. Add:
- A **Verification Status** column showing a colored dot: red for Unverified, yellow for Partially Verified, green for Verified. This gives an at-a-glance sense of data quality across the whole list.
- A **Scope** filter dropdown (All / Covered / Reference) so you can focus on your core records vs. reference stubs.
- The existing **Rank** column should show actual rank (Cardinal/Archbishop/Bishop) with proper color-coding, not "Bishop" for everyone.

### 4C: Sticky Bishop Header on Edit Page

Above the tabs on the edit page, show a sticky header bar with:
- The bishop's portrait thumbnail (small, ~40px)
- Full display name with proper title (e.g., "Most Rev. Samuel J. Aquila")
- Rank badge (Cardinal/Archbishop/Bishop with correct color)
- "View on site →" link (opens public page in new tab)
- Verification status indicator (colored dot)

This stays visible as you switch tabs and scroll within a tab, so you always know who you're editing.

---

## Important Implementation Notes

1. **Read before writing.** Before implementing any of this, read the current admin pages, API routes, and Prisma schema. Understand the existing patterns for form handling, API calls, and component structure. Follow existing conventions — don't introduce new patterns (e.g., if existing admin pages use fetch + useState, don't switch to React Query or server actions unless they're already used elsewhere).

2. **Don't break existing functionality.** The bishop edit page already has working assignment editing, consecration editing, portrait upload, etc. The tabbed layout reorganizes this — it doesn't replace the underlying logic. Move existing form components into their new tab homes.

3. **Searchable dropdowns for See and Person references.** These likely already exist for the assignment and consecration forms. Reuse them. If they don't exist, create a generic `SearchableSelect` component that queries the relevant API endpoint with debounced text input.

4. **The DataReview auto-apply logic needs to be careful.** When approving a FIELD_DISCREPANCY, the system updates a single field on an entity. Map the `field` string to the correct Prisma field name. Only allow auto-apply for simple scalar fields (strings, dates, booleans). For relationship fields (foreign keys), fall through to manual handling.

5. **Toast notifications.** Keep it lightweight. A simple `Toast` component with `useContext` for showing success/error messages. Green for success, red for error. Auto-dismiss after 3 seconds. No external library needed.

6. **Panel URL persistence.** Use a URL query param like `?selected=uuid` for the open bishop/diocese/review. This way refreshing keeps the same record open, and you can share a direct link to a specific record's edit panel.

7. **Design tokens.** Selected row highlight: light burgundy tint. Panel header: burgundy `#7A1B2E` accents. Background: `#FAF8F5`. Badges: use the existing rank badge color pattern — scarlet for cardinals/critical, green for bishops/archbishops/verified, muted gray for unverified/pending. Public Sans for all admin typography. Assignment cards with `isCurrent: true` get a burgundy left border. Inline edit fields should have a subtle transition — clicking the pencil smoothly reveals the input.

8. **Migration order matters.** Create and run the Prisma migration first. Then build the seed script for setting seeType on existing records. Then build the API routes. Then the UI. Don't try to do it all at once.

9. **Panel responsiveness.** On narrower viewports (< 1024px), the panel should overlay the list as a full-width sheet rather than sitting side-by-side. On wider viewports (> 1280px), the panel and list should coexist comfortably with roughly 40% list / 60% panel.

---

## Part 5: "Appointing Pope" Filter Fix

### The Problem

The `appointingPope` field on Assignment is currently wrong — nearly every record says "Francis" regardless of when the appointment actually happened (e.g., Bishop Boxie, appointed and ordained under Leo XIV in 2025, shows Francis). This came from the original import script. Additionally, the "Appointing Pope" research filter on the bishops search page is looking at the wrong assignment — it pulls from the current/most recent assignment rather than the person's *first* episcopal appointment. A Benedict bishop who was later transferred by Francis would show up under Francis in the filter.

### What "Appointing Pope" Actually Means

In the context of this directory, "appointing pope" means "the pope who elevated this person to the episcopate" — i.e., the pope who reigned when the person was first appointed as a bishop. It's a person-level fact that happens once, not an assignment-level fact that varies. A bishop is a "Benedict bishop" or a "Francis bishop" or a "Leo XIV bishop" based on who first made them a bishop, regardless of later transfers.

### The Fix: Decouple the Filter from the Stored Field

Rather than trying to fix 1,200+ `appointingPope` strings and then hoping future data entry keeps them correct, build the filter from dates. Papal reigns are non-overlapping and exhaustive (no appointments happen during sede vacante — this is canon law), so the mapping is completely deterministic.

Create a utility — `src/lib/utils/papalReigns.ts` — with the papal reign date table:

```typescript
const PAPAL_REIGNS = [
  { name: 'Pius XII', start: '1939-03-02', end: '1958-10-09' },
  { name: 'John XXIII', start: '1958-10-28', end: '1963-06-03' },
  { name: 'Paul VI', start: '1963-06-21', end: '1978-08-06' },
  { name: 'John Paul I', start: '1978-08-26', end: '1978-09-28' },
  { name: 'John Paul II', start: '1978-10-16', end: '2005-04-02' },
  { name: 'Benedict XVI', start: '2005-04-19', end: '2013-02-28' },
  { name: 'Francis', start: '2013-03-13', end: '2025-04-21' },
  { name: 'Leo XIV', start: '2025-05-08', end: null },
] as const;
```

Export two functions:
- `getPopeForDate(date: Date): string | null` — returns the pope reigning on that date
- `getDateRangeForPope(popeName: string): { start: Date, end: Date | null } | null` — returns the reign dates for a given pope name

### Update the Bishops Search Filter

The "Appointing Pope" filter on the bishops search page should:

1. When a pope is selected in the filter, convert it to a date range using `getDateRangeForPope`
2. Query for persons whose **earliest episcopal assignment** `startDate` falls within that range — not the current assignment, not any arbitrary assignment, the *first* one (i.e., the assignment with the earliest `startDate` where the `role` is an episcopal role: `diocesan_bishop`, `auxiliary_bishop`, `coadjutor_bishop`, `archbishop`, or equivalent)
3. This makes the filter accurate by definition, regardless of what's stored in `appointingPope` on any assignment

The filter dropdown should list only popes who actually have bishops in the database — no need to show Pius XII if no living bishop was appointed that far back. Query the earliest episcopal assignment dates, map them to popes, and build the dropdown from the results.

### Keep the Per-Assignment Field for Later Cleanup

Don't remove `appointingPope` from Assignment — it's still useful as historical detail on the timeline (e.g., "Appointed Archbishop of Denver by Pope Francis"). The data review agent (Part 2+) can flag and correct the bad values over time using the same `getPopeForDate` utility against each assignment's `startDate`. But the search filter should not depend on this field.

### Data Integrity Check (for the agent, when implemented)

Add this to the agent's integrity audit job: for every Assignment with an `appointingPope` value, compare it against `getPopeForDate(startDate)`. Any mismatch is a `DATA_INTEGRITY` review: "Assignment to Denver (startDate 2025-06-15) has appointingPope 'Francis' but Leo XIV was reigning on that date." Given the scale of bad data, the agent should group these into a single batch with a summary ("1,847 assignments have incorrect appointingPope") rather than creating 1,847 individual reviews.

### Fix "Recently Moved" / "Recently Appointed" Sort on Bishops Page

The "Recently moved" sort option is broken — it's showing Bishop Spencer first even though he retired in June and his profile hasn't been updated with any meaningful change since. This is likely because:

1. The sort is keyed to `person.updatedAt`, which got bumped on every record during the Part 1 migration (adding `verificationStatus`/`scope` defaults), OR
2. The sort is using the wrong date field entirely (e.g., an assignment's `endDate` instead of `startDate`)

**What "recently moved/appointed" should mean:** bishops sorted by the `startDate` of their most recent `isCurrent = true` assignment, descending (newest first). This answers the question "who most recently started a new role?" A retirement (which sets `endDate` and clears `isCurrent`) should make someone *disappear* from this sort, not float to the top.

**Fix:** Find the sort logic for "Recently moved" / "Recently Appointed" (likely in `lib/queries/bishops.ts` or the bishops page component). Change it to:
- Join to assignments where `isCurrent = true`
- Order by `assignment.startDate` descending
- Bishops with no current assignment (retired, deceased) should sort to the bottom or be excluded from this sort option entirely

Also check: does the sort option still say "Recently Moved"? Per earlier spec work, it was supposed to be renamed to "Appointment Date" with an ascending/descending toggle. If that rename hasn't happened yet, do it now. "Appointment Date (Newest)" and "Appointment Date (Oldest)" are clearer than "Recently Moved."


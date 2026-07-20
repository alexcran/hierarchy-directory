import { Document, Page, View, Text, Image, Font, StyleSheet } from '@react-pdf/renderer'
import type { BishopEntry, DirectoryConfig } from './types'
import { getRankColor } from '@/lib/utils/personStatus'

Font.register({
  family: 'CormorantGaramond',
  fonts: [
    { src: '/fonts/CormorantGaramond-Regular.ttf',        fontWeight: 'normal',   fontStyle: 'normal' },
    { src: '/fonts/CormorantGaramond-SemiBold.ttf',       fontWeight: 'semibold', fontStyle: 'normal' },
    { src: '/fonts/CormorantGaramond-Bold.ttf',           fontWeight: 'bold',     fontStyle: 'normal' },
    { src: '/fonts/CormorantGaramond-Italic.ttf',         fontWeight: 'normal',   fontStyle: 'italic' },
    { src: '/fonts/CormorantGaramond-SemiBoldItalic.ttf', fontWeight: 'semibold', fontStyle: 'italic' },
  ],
})

Font.register({
  family: 'PublicSans',
  fonts: [
    { src: '/fonts/PublicSans-Regular.ttf',  fontWeight: 'normal',   fontStyle: 'normal' },
    { src: '/fonts/PublicSans-SemiBold.ttf', fontWeight: 'semibold', fontStyle: 'normal' },
    { src: '/fonts/PublicSans-Bold.ttf',     fontWeight: 'bold',     fontStyle: 'normal' },
    { src: '/fonts/PublicSans-Italic.ttf',   fontWeight: 'normal',   fontStyle: 'italic' },
  ],
})

// ─── Styles ───────────────────────────────────────────────────────────────────

const COLORS = {
  text:      '#1A1714',
  secondary: '#6B6560',
  tertiary:  '#9C958D',
  burgundy:  '#6B1A2A',
  green:     '#007A00',
  scarlet:   '#C41E3A',
  black:     '#1A1714',
  border:    '#E8E4E0',
  surface:   '#F5F3F0',
}

const styles = StyleSheet.create({
  page: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 36,
    paddingTop: 20,
    paddingBottom: 30,
    fontFamily: 'PublicSans',
  },
  coverPage: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 72,
    paddingVertical: 80,
    justifyContent: 'center',
    alignItems: 'center',
  },
  coverTitle: {
    fontFamily: 'CormorantGaramond',
    fontSize: 32,
    fontWeight: 'semibold',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 16,
  },
  coverSubtitle: {
    fontFamily: 'PublicSans',
    fontSize: 14,
    color: COLORS.secondary,
    textAlign: 'center',
    marginBottom: 8,
  },
  coverDivider: {
    width: 48,
    height: 1,
    backgroundColor: COLORS.burgundy,
    marginVertical: 24,
  },
  documentHeader: {
    marginBottom: 8,
  },
  documentHeaderTitle: {
    fontFamily: 'CormorantGaramond',
    fontSize: 24,
    fontWeight: 'semibold',
    color: COLORS.text,
  },
  documentHeaderSubtitle: {
    fontFamily: 'PublicSans',
    fontSize: 9,
    color: COLORS.secondary,
    marginTop: 4,
  },
  documentHeaderDate: {
    fontFamily: 'PublicSans',
    fontSize: 8,
    color: COLORS.tertiary,
    marginTop: 6,
  },
  // Grid
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 0,
  },
  // Bishop cell
  cell: {
    padding: 8,
    alignItems: 'center',
  },
  portrait: {
    backgroundColor: COLORS.surface,
    objectFit: 'cover',
    objectPosition: 'center top',
  },
  portraitFrame: {
    marginBottom: 4,
    overflow: 'hidden',
  },
  portraitRankBar: {
    height: 3,
  },
  initialsContainer: {
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  initialsText: {
    fontFamily: 'PublicSans',
    fontWeight: 'bold',
    color: COLORS.secondary,
    textTransform: 'uppercase',
  },
  bishopName: {
    fontFamily: 'CormorantGaramond',
    fontWeight: 'bold',
    color: COLORS.text,
    textAlign: 'center',
  },
  metaPrimary: {
    fontFamily: 'PublicSans',
    color: COLORS.secondary,
    textAlign: 'center',
    marginTop: 1,
  },
  metaSecondary: {
    fontFamily: 'PublicSans',
    color: COLORS.tertiary,
    textAlign: 'center',
    marginTop: 1,
  },
  metaItalic: {
    fontFamily: 'PublicSans',
    color: COLORS.tertiary,
    textAlign: 'center',
    marginTop: 1,
    fontStyle: 'italic',
  },
  // Footer
  footer: {
    position: 'absolute',
    bottom: 8,
    left: 36,
    right: 36,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerRule: {
    position: 'absolute',
    bottom: 26,
    left: 36,
    right: 36,
    height: 1,
    backgroundColor: COLORS.border,
  },
  footerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footerCenter: {
    position: 'absolute',
    bottom: 14,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  footerText: {
    fontFamily: 'PublicSans',
    fontSize: 9,
    color: COLORS.secondary,
  },
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getInitials(bishop: BishopEntry): string {
  return ((bishop.firstName[0] ?? '') + (bishop.lastName[0] ?? '')).toUpperCase() || '?'
}


function fmtDate(iso: string | null | undefined, prefix = ''): string | null {
  if (!iso) return null
  const d = new Date(iso)
  const s = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return prefix ? `${prefix} ${s}` : s
}

function fmtCardinalRank(rank: string | null | undefined): string | null {
  if (!rank) return null
  const labels: Record<string, string> = {
    bishop: 'Cardinal Bishop',
    priest: 'Cardinal Priest',
    deacon: 'Cardinal Deacon',
  }
  return labels[rank] ?? rank
}

// Seniority tier (lower number = higher precedence):
//   0  Cardinals active      4  Diocesan bishops active
//   1  Cardinals emeritus    5  Diocesan bishops emeritus
//   2  Archbishops active    6  Auxiliary bishops active
//   3  Archbishops emeritus  7  Auxiliary bishops emeritus
//                            8  Bishop-elects (all types)
function getSeniorityTier(bishop: BishopEntry): number {
  const role = (bishop.currentRole ?? '').toLowerCase()
  const isEmeritus = role.endsWith('_emeritus')
  const isElect    = role.endsWith('_elect')

  // All elects go to the final tier — a future consecration date does not promote them
  if (isElect) return 8

  // Cardinals: active vs emeritus/retired
  if (bishop.isCardinal) {
    return !role || isEmeritus ? 1 : 0
  }

  // Emeriti — determine which rank they held
  if (isEmeritus) {
    if (role === 'archbishop_emeritus') return 3
    if (role === 'bishop_emeritus') return bishop.seeType === 'ARCHDIOCESE' || bishop.seeType === 'ARCHEPARCHY' ? 3 : 5
    if (role === 'coadjutor_emeritus') return 5
    if (role === 'auxiliary_emeritus' || role === 'auxiliary_bishop_emeritus') return 7
    return 7
  }

  // Active roles
  const ARCHBISHOP_ROLES = ['archbishop', 'metropolitan', 'major_archbishop', 'primate', 'apostolic_nuncio', 'patriarch']
  const DIOCESAN_ROLES   = ['ordinary', 'diocesan_bishop', 'coadjutor', 'apostolic_administrator']
  const AUXILIARY_ROLES  = ['auxiliary']

  if (ARCHBISHOP_ROLES.includes(role)) return 2
  if (DIOCESAN_ROLES.includes(role))   return 4
  if (AUXILIARY_ROLES.includes(role))  return 6
  return 8
}

function sortBishops(bishops: BishopEntry[], config: DirectoryConfig): BishopEntry[] {
  if (config.sort === 'manual') return bishops
  const copy = [...bishops]
  if (config.sort === 'alphabetical') {
    copy.sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
  } else if (config.sort === 'see') {
    copy.sort((a, b) => (a.currentSee ?? '').localeCompare(b.currentSee ?? ''))
  } else if (config.sort === 'seniority') {
    const dir = config.seniorityDirection === 'desc' ? -1 : 1
    copy.sort((a, b) => {
      const tierA = getSeniorityTier(a)
      const tierB = getSeniorityTier(b)
      if (tierA !== tierB) return dir * (tierA - tierB)

      // Bishop-elects: sort by appointment date
      if (tierA === 8) {
        const da = a.assignmentStartDate ? new Date(a.assignmentStartDate).getTime() : Infinity
        const db = b.assignmentStartDate ? new Date(b.assignmentStartDate).getTime() : Infinity
        if (da !== db) return dir * (da - db)
      } else {
        // Everyone else: sort by episcopal consecration date (earliest = most senior)
        const da = a.episcopalConsDate ? new Date(a.episcopalConsDate).getTime() : Infinity
        const db = b.episcopalConsDate ? new Date(b.episcopalConsDate).getTime() : Infinity
        if (da !== db) return dir * (da - db)
      }

      // Tiebreaker 1: priesthood ordination date
      const pa = a.priestOrdDate ? new Date(a.priestOrdDate).getTime() : Infinity
      const pb = b.priestOrdDate ? new Date(b.priestOrdDate).getTime() : Infinity
      if (pa !== pb) return dir * (pa - pb)

      // Tiebreaker 2: last name
      return dir * a.lastName.localeCompare(b.lastName)
    })
  }
  return copy
}

// ─── Column count and cell size ───────────────────────────────────────────────

const DENSITY_COLS: Record<DirectoryConfig['gridDensity'], number> = {
  large:   3,
  standard: 3,
  medium:  4,
  small:   5,
}

const PORTRAIT_SIZE: Record<DirectoryConfig['gridDensity'], { w: number; h: number }> = {
  large:   { w: 155, h: 207 },
  standard:{ w: 120, h: 160 },
  medium:  { w: 78,  h: 104 },
  small:   { w: 55,  h: 73  },
}

const CELL_PADDING_Y: Record<DirectoryConfig['gridDensity'], number> = {
  large:    4,
  standard: 4,
  medium:   3,
  small:    2,
}

const FONT_SIZE: Record<DirectoryConfig['gridDensity'], { name: number; meta: number; small: number }> = {
  large:   { name: 12, meta: 9,   small: 8   },
  standard:{ name: 10, meta: 7.5, small: 6.8 },
  medium:  { name: 8.5, meta: 6.5, small: 6 },
  small:   { name: 7.2, meta: 5.8, small: 5.3 },
}

// ─── Bishop Cell ──────────────────────────────────────────────────────────────

function BishopCell({
  bishop,
  colWidth,
  config,
}: {
  bishop: BishopEntry
  colWidth: number
  config: DirectoryConfig
}) {
  const portrait  = PORTRAIT_SIZE[config.gridDensity]
  const fonts     = FONT_SIZE[config.gridDensity]
  const { fields } = config
  const cellPaddingX = config.gridDensity === 'large' || config.gridDensity === 'standard' ? 0 : 4
  const cellPaddingY = CELL_PADDING_Y[config.gridDensity]
  const w = colWidth - cellPaddingX * 2
  const portraitW = Math.min(portrait.w, w)
  const portraitH = Math.round(portraitW * 4 / 3)
  const isElect = bishop.currentRole?.endsWith('_elect') ?? false
  const hasCurrentConsecration = !!(bishop.episcopalConsDate && new Date(bishop.episcopalConsDate) <= new Date())
  const isPriestElect = isElect && !hasCurrentConsecration
  const rankColor = getRankColor({ isLaicized: bishop.isLaicized ?? false, isCardinal: bishop.isCardinal, isPriestElect })

  return (
    <View style={[
      styles.cell,
      { width: colWidth, paddingHorizontal: cellPaddingX, paddingVertical: cellPaddingY },
    ]}>
      {/* Portrait — always shown */}
      <View style={[styles.portraitFrame, { width: portraitW, height: portraitH + 3 }]}>
        {bishop.portraitUrl ? (
          // eslint-disable-next-line jsx-a11y/alt-text
          <Image src={bishop.portraitUrl} style={[styles.portrait, { width: portraitW, height: portraitH }]} />
        ) : (
          <View style={[styles.initialsContainer, { width: portraitW, height: portraitH }]}>
            <Text style={[styles.initialsText, { fontSize: portraitW * 0.25 }]}>
              {getInitials(bishop)}
            </Text>
          </View>
        )}
        <View style={[styles.portraitRankBar, { width: portraitW, backgroundColor: rankColor }]} />
      </View>

      {/* Style of address — italic, rank color; shown before name */}
      {fields.styleOfAddress && bishop.styleOfAddress && (
        <Text style={[styles.metaItalic, { fontSize: fonts.small, width: w, color: rankColor, marginTop: 2 }]}>
          {bishop.styleOfAddress}
        </Text>
      )}

      {/* Name — always shown */}
      <Text style={[styles.bishopName, { fontSize: fonts.name, width: w }]}>
        {bishop.displayName}
      </Text>

      {/* Current Role group — title then see */}
      {fields.title && bishop.currentTitle && (
        <Text style={[styles.metaPrimary, { fontSize: fonts.meta, width: w }]}>
          {bishop.currentTitle}
        </Text>
      )}
      {fields.diocese && bishop.currentSee && (
        <Text style={[styles.metaPrimary, { fontSize: fonts.meta, width: w }]}>
          {bishop.currentSee}
        </Text>
      )}

      {/* Biographical group */}
      {fields.dateOfBirth && bishop.dateOfBirth && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {fmtDate(bishop.dateOfBirth, 'b.')}
        </Text>
      )}
      {fields.placeOfBirth && bishop.placeOfBirth && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {bishop.placeOfBirth}
        </Text>
      )}
      {fields.dateOfDeath && bishop.dateOfDeath && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {fmtDate(bishop.dateOfDeath, 'd.')}
        </Text>
      )}

      {/* Ordination group */}
      {fields.priestOrdDate && bishop.priestOrdDate && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {fmtDate(bishop.priestOrdDate, 'Ord.')}
        </Text>
      )}
      {fields.priestOrdLocation && bishop.priestOrdLocation && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {bishop.priestOrdLocation}
        </Text>
      )}
      {fields.episcopalConsDate && bishop.episcopalConsDate && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {fmtDate(bishop.episcopalConsDate, 'Cons.')}
        </Text>
      )}
      {fields.episcopalConsLocation && bishop.episcopalConsLocation && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {bishop.episcopalConsLocation}
        </Text>
      )}
      {fields.principalConsecrator && bishop.principalConsecrator && (
        <Text style={[styles.metaItalic, { fontSize: fonts.small, width: w }]}>
          by {bishop.principalConsecrator}
        </Text>
      )}

      {/* Cardinal group */}
      {fields.cardinalDateCreated && bishop.cardinalDateCreated && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {fmtDate(bishop.cardinalDateCreated, 'Cardinal')}
        </Text>
      )}
      {fields.cardinalRank && bishop.cardinalRank && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {fmtCardinalRank(bishop.cardinalRank)}
        </Text>
      )}

      {/* Other group */}
      {fields.rite && bishop.rite && bishop.rite !== 'Latin' && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {bishop.rite}
        </Text>
      )}
      {fields.religiousOrder && bishop.religiousOrder && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {bishop.religiousOrder}
        </Text>
      )}
      {fields.education && bishop.education && (
        <Text style={[styles.metaSecondary, { fontSize: fonts.small, width: w }]}>
          {bishop.education}
        </Text>
      )}
    </View>
  )
}

// ─── Document ─────────────────────────────────────────────────────────────────

const PAGE_SIZE_MAP: Record<DirectoryConfig['pageSize'], [number, number]> = {
  letter: [612, 792],
  a4:     [595, 842],
}

export function DirectoryPDFDocument({
  bishops,
  config,
  generatedDate,
  logoSrc,
}: {
  bishops: BishopEntry[]
  config: DirectoryConfig
  generatedDate: string
  logoSrc?: string
}) {
  const sorted = sortBishops(bishops, config)
  const cols = DENSITY_COLS[config.gridDensity]
  const [pageW] = PAGE_SIZE_MAP[config.pageSize]
  const pagePaddingX = 36
  const GRID_GAP: Record<DirectoryConfig['gridDensity'], { col: number; row: number }> = {
    large:    { col: 24, row: 12 },
    standard: { col: 18, row: 8  },
    medium:   { col: 12, row: 8  },
    small:    { col: 8,  row: 4  },
  }
  const colGap = GRID_GAP[config.gridDensity].col
  const rowGap = GRID_GAP[config.gridDensity].row
  const contentWidth = pageW - pagePaddingX * 2
  const colWidth = Math.floor((contentWidth - colGap * (cols - 1)) / cols)
  const footerText = `${config.headerEnabled ? '' : `Created ${generatedDate} · `}Portraits courtesy of their respective copyright holders.`

  // Group sorted bishops into rows of `cols` so each row can be kept atomic.
  const rows: BishopEntry[][] = []
  for (let i = 0; i < sorted.length; i += cols) {
    rows.push(sorted.slice(i, i + cols))
  }

  return (
    <Document title={config.headerTitle || config.coverTitle} author="hierarchy.directory">
      {/* Cover page */}
      {config.coverPage && (
        <Page size={PAGE_SIZE_MAP[config.pageSize]} style={styles.coverPage}>
          <View style={{ alignItems: 'center' }}>
            <Text style={styles.coverTitle}>{config.coverTitle || 'Catholic Bishops Directory'}</Text>
            <View style={styles.coverDivider} />
            {config.coverSubtitle && (
              <Text style={styles.coverSubtitle}>{config.coverSubtitle}</Text>
            )}
          </View>
          {logoSrc && (
            <View style={styles.footerCenter}>
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              <Image src={logoSrc} style={{ width: 100 }} />
            </View>
          )}
        </Page>
      )}

      {/* Bishop grid — single Page; React PDF paginates overflow naturally.
          Each row View has wrap={false} so a row is never split across pages. */}
      <Page
        size={PAGE_SIZE_MAP[config.pageSize]}
        style={[styles.page, { paddingHorizontal: pagePaddingX }]}
      >
        {config.headerEnabled && (
          <View style={styles.documentHeader}>
            <Text style={styles.documentHeaderTitle}>{config.headerTitle || 'Selected Bishops'}</Text>
            {config.headerSubtitle && (
              <Text style={styles.documentHeaderSubtitle}>{config.headerSubtitle}</Text>
            )}
            <Text style={styles.documentHeaderDate}>Created {generatedDate}</Text>
          </View>
        )}

        <View>
          {rows.map((rowBishops, rowIdx) => (
            <View
              key={rowIdx}
              wrap={false}
              style={{
                flexDirection: 'row',
                columnGap: colGap,
                marginBottom: rowIdx < rows.length - 1 ? rowGap : 0,
              }}
            >
              {rowBishops.map((bishop) => (
                <BishopCell
                  key={bishop.id}
                  bishop={bishop}
                  colWidth={colWidth}
                  config={config}
                />
              ))}
            </View>
          ))}
        </View>

        <View fixed style={[styles.footerRule, { left: pagePaddingX, right: pagePaddingX }]} />
        <View fixed style={[styles.footer, { left: pagePaddingX, right: pagePaddingX }]}>
          <View style={styles.footerBrand}>
            {logoSrc
              // eslint-disable-next-line jsx-a11y/alt-text
              ? <Image src={logoSrc} style={{ width: 58 }} />
              : <Text style={styles.footerText}>hierarchy.directory</Text>
            }
            <Text style={[styles.footerText, { color: COLORS.tertiary }]}>{footerText}</Text>
          </View>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }) => {
              const n = config.coverPage ? pageNumber - 1 : pageNumber
              const t = config.coverPage ? totalPages - 1 : totalPages
              if (t <= 1) return ''
              return `Page ${n} of ${t}`
            }}
          />
        </View>
      </Page>
    </Document>
  )
}

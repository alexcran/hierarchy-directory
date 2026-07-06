import prisma from '@/lib/prisma'
import { QuickImportClient } from './QuickImportClient'

export default async function ImportPage() {
  let lookupError = ''
  let countries: Array<{ id: string; name: string; isoCode: string }> = []
  let rites: Array<{ id: string; name: string; type: string }> = []
  let religiousOrders: Array<{ id: string; fullName: string; abbreviation: string; commonName: string | null }> = []

  try {
    countries = await prisma.country.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, isoCode: true } })
    rites = await prisma.rite.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, type: true } })
    religiousOrders = await prisma.religiousOrder.findMany({
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true, abbreviation: true, commonName: true },
    })
  } catch (err) {
    lookupError = err instanceof Error ? err.message : 'Lookup tables could not be loaded.'
  }

  return (
    <QuickImportClient
      countries={countries}
      rites={rites}
      religiousOrders={religiousOrders}
      lookupError={lookupError}
    />
  )
}

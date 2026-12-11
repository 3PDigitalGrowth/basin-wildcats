/**
 * Club updates from Mel's emails of 9 and 16 November 2026. Idempotent:
 * matches media by filename, sponsors by name and blocks by type, so a re-run
 * leaves the same result.
 *
 *  - Homepage hero: the Wildcat (Mel's own artwork, fist pump) replaces the
 *    stock player photo, standing on the green club circle.
 *  - Sponsors: Barry Plant Boronia, McDonald's (Kilsyth, Ferntree Gully and
 *    Knoxfield), Cafe Brontos and Domino's, with logos cut from the club's
 *    "Proudly supported by" graphic. Richardson Arch Group hidden, not deleted.
 *  - Committee: Rachel Barclay (Treasurer) and Ruth Howard (Merchandise). The
 *    AGM nominations section comes off now the AGM (11 Nov) has passed. The
 *    Committee page cards now read Site settings > Contact, so the club edits
 *    committee details in one place.
 *  - Fees: bank details removed (the club has changed banks; members ask the
 *    Treasurer, and most fees go through PlayHQ).
 *
 * Source files are in content/client-assets/2026-11-16 (gitignored).
 *
 * Run from the `site` folder:
 *   pnpm payload run src/scripts/club-updates-dec-2026.ts
 * then clear the cache: GET /api/revalidate?all=1 and ?path=/fees, /committee,
 * /sponsors (Bearer CRON_SECRET).
 */
import { getPayload } from 'payload'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import config from '@payload-config'
import type { Media, Page } from '../payload-types'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ASSETS = path.resolve(__dirname, '../../../content/client-assets/2026-11-16')

const noRevalidate = { context: { disableRevalidate: true } }

const SECRETARY = 'secretary.thebasinwildcats@gmail.com'
const TREASURER = 'treasurer.thebasinwildcats@gmail.com'

const committee = [
  { role: 'President', name: 'Steve Geddes', email: 'president.thebasinwildcats@gmail.com' },
  { role: 'Vice President', name: null, email: 'vicepresident@basinwildcats.com' },
  { role: 'Secretary', name: null, email: SECRETARY },
  { role: 'Treasurer', name: 'Rachel Barclay', email: TREASURER },
  { role: 'Socials', name: 'Mel Jones', email: 'socials.thebasinwildcats@gmail.com' },
  { role: 'Merchandise', name: 'Ruth Howard', email: null },
]

// Logo crops from the 1080 x 1350 sponsors graphic: [left, top, width, height]
const logoCrops: Record<string, [number, number, number, number]> = {
  "McDonald's": [58, 392, 460, 400],
  'Barry Plant Boronia': [550, 505, 484, 130],
  "Domino's": [96, 900, 400, 320],
  'Cafe Brontos': [604, 862, 378, 400],
}

const sponsorsWanted: Record<string, { order: number; supports: string; url?: string }> = {
  'Barry Plant Boronia': { order: 1, supports: 'Club sponsor', url: 'https://www.barryplant.com.au/boronia' },
  "McDonald's": { order: 2, supports: 'Kilsyth, Ferntree Gully and Knoxfield' },
  'Cafe Brontos': { order: 3, supports: 'Club sponsor', url: 'https://cafebrontos.com.au/' },
  "Domino's": { order: 4, supports: 'Club sponsor' },
}

const textNode = (text: string, format = 0) => ({
  type: 'text',
  version: 1,
  text,
  format,
  detail: 0,
  mode: 'normal',
  style: '',
})

const mailLink = (email: string) => ({
  type: 'link',
  version: 3,
  fields: { url: `mailto:${email}`, newTab: false, linkType: 'custom' },
  children: [textNode(email)],
  direction: 'ltr',
  format: '',
  indent: 0,
})

const lexical = (children: unknown[]) => ({
  root: { type: 'root', children, direction: 'ltr' as const, format: '' as const, indent: 0, version: 1 },
})

const mentions = (value: unknown, needle: string) => JSON.stringify(value ?? '').includes(needle)

async function main() {
  const payload = await getPayload({ config })

  const upsertMedia = async (filename: string, data: Buffer, alt: string): Promise<Media> => {
    const existing = await payload.find({
      collection: 'media',
      where: { filename: { equals: filename } },
      limit: 1,
    })
    if (existing.docs[0]) return existing.docs[0]
    const doc = await payload.create({
      collection: 'media',
      data: { alt },
      file: { data, name: filename, mimetype: 'image/png', size: data.length },
    })
    console.log(`  uploaded ${filename} (id ${doc.id})`)
    return doc
  }

  // 1. Homepage hero: the Wildcat on the green circle ---------------------
  // Trim the transparent margin so the feet sit on the stat bar.
  const mascotPng = await sharp(path.join(ASSETS, 'mascot-fist-pump.png'))
    .trim({ threshold: 1 })
    .png({ compressionLevel: 9 })
    .toBuffer()
  const mascot = await upsertMedia(
    'wildcat-mascot-fist-pump.png',
    mascotPng,
    'The Wildcat, the club mascot, pumping a fist in the green and red Wildcats kit with a basketball',
  )

  const home = (
    await payload.find({ collection: 'pages', where: { slug: { equals: 'home' } }, depth: 0, limit: 1 })
  ).docs[0] as Page | undefined
  if (!home) throw new Error('home page not found')
  await payload.update({
    collection: 'pages',
    id: home.id,
    data: { hero: { ...home.hero, media: mascot.id, mediaStyle: 'cutout' }, _status: 'published' },
    ...noRevalidate,
  })
  console.log('  homepage hero: the Wildcat, cut-out style')

  // 2. Sponsors ------------------------------------------------------------
  const graphic = path.join(ASSETS, 'sponsors-graphic-2026-10-21.png')
  const sponsors = await payload.find({ collection: 'sponsors', limit: 50, depth: 0 })
  for (const [name, info] of Object.entries(sponsorsWanted)) {
    const [left, top, width, height] = logoCrops[name]
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
    const logoData = await sharp(graphic)
      .extract({ left, top, width, height })
      .resize({ height: 168 })
      .png({ compressionLevel: 9 })
      .toBuffer()
    const logo = await upsertMedia(`sponsor-logo-${slug}.png`, logoData, `${name} logo`)
    const data = { active: true, order: info.order, supports: info.supports, logo: logo.id, ...(info.url ? { url: info.url } : {}) }
    const existing = sponsors.docs.find((s) => s.name === name)
    if (existing) {
      await payload.update({ collection: 'sponsors', id: existing.id, data, ...noRevalidate })
    } else {
      await payload.create({ collection: 'sponsors', data: { name, ...data }, ...noRevalidate })
      console.log(`  added sponsor ${name}`)
    }
  }
  for (const s of sponsors.docs) {
    if (!sponsorsWanted[s.name] && s.active) {
      await payload.update({ collection: 'sponsors', id: s.id, data: { active: false }, ...noRevalidate })
      console.log(`  hid sponsor ${s.name}`)
    }
  }

  // 3. Committee page and site contacts ---------------------------------
  const committeePage = (
    await payload.find({ collection: 'pages', where: { slug: { equals: 'committee' } }, depth: 0, limit: 1 })
  ).docs[0] as Page | undefined
  if (!committeePage) throw new Error('committee page not found')
  const committeeLayout = (committeePage.layout || [])
    .filter((b) => !(b.blockType === 'content' && mentions(b, 'open for nomination')))
    // One place to edit: the Who's who cards read Site settings > Contact.
    .map((b) => (b.blockType === 'contactCards' ? { ...b, source: 'settings' as const, contacts: [] } : b))
  await payload.update({
    collection: 'pages',
    id: committeePage.id,
    data: { layout: committeeLayout, _status: 'published' },
    ...noRevalidate,
  })
  await payload.updateGlobal({ slug: 'site-settings', data: { contacts: committee }, ...noRevalidate })
  console.log(`  committee: ${committeeLayout.map((b) => b.blockType).join(', ')}; site contacts updated`)

  // 4. Fees: bank details off ---------------------------------------------
  const fees = (
    await payload.find({ collection: 'pages', where: { slug: { equals: 'fees' } }, depth: 0, limit: 1 })
  ).docs[0] as Page | undefined
  if (!fees) throw new Error('fees page not found')
  const payingNote = lexical([
    {
      type: 'heading',
      tag: 'h3',
      version: 1,
      children: [textNode('Paying your fees')],
      direction: 'ltr',
      format: '',
      indent: 0,
    },
    {
      type: 'paragraph',
      version: 1,
      children: [
        textNode(
          'Most fees are paid through PlayHQ when you register. If you need to pay by bank transfer, email the Treasurer at ',
        ),
        mailLink(TREASURER),
        textNode(" for the club's bank details."),
      ],
      direction: 'ltr',
      format: '',
      indent: 0,
      textFormat: 0,
    },
  ])
  let replaced = 0
  const feesLayout = (fees.layout || []).map((b) => {
    if (b.blockType !== 'content' || !b.columns) return b
    return {
      ...b,
      columns: b.columns.map((col) => {
        if (!mentions(col.richText, 'BSB')) return col
        replaced++
        return { ...col, richText: payingNote }
      }),
    }
  })
  await payload.update({
    collection: 'pages',
    id: fees.id,
    data: { layout: feesLayout as Page['layout'], _status: 'published' },
    ...noRevalidate,
  })
  console.log(`  fees: ${replaced} bank details column(s) replaced`)

  await payload.destroy()
}

try {
  await main()
  process.exitCode = 0
} catch (err) {
  console.error(err)
  process.exitCode = 1
}

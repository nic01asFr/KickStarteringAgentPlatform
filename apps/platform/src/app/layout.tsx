import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { JsonLd } from '@/components/JsonLd'
import { WebMcp } from '@/components/WebMcp'
import { REPO_URL, SITE_NAME, SITE_ORIGIN, SITE_URL } from '@/lib/site'
import './globals.css'

const DESCRIPTION =
  'Build in public. Every commit, decision, and community signal tracked automatically via a local MCP plugin.'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: 'BigStarter — The Kickstarter for Vibe Coding',
  description: DESCRIPTION,
  openGraph: {
    title: 'BigStarter — The Kickstarter for Vibe Coding',
    description: DESCRIPTION,
    url: `${SITE_URL}/`,
    siteName: SITE_NAME,
    type: 'website',
  },
  alternates: {
    canonical: `${SITE_URL}/`,
    types: { 'text/markdown': `${SITE_URL}/llms.txt`, 'application/json': `${SITE_URL}/api/index.json` },
  },
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-gray-950 text-gray-100 font-sans antialiased">
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: SITE_NAME,
            url: `${SITE_URL}/`,
            description: DESCRIPTION,
            sameAs: [REPO_URL],
          }}
        />
        <WebMcp />
        {children}
        {/* Couche commune des vitrines nic01asFr : bandeau vers le hub, « In the same set », JSON-LD. */}
        <script src="https://nic01asfr.github.io/reseau.js" data-projet="kickstarteringagentplatform" defer />
      </body>
    </html>
  )
}

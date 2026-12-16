# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A mixed audience, with no single primary reader (confirmed):

- **Hiring managers and recruiters** in security, deciding whether to interview.
- **Prospective clients** looking for someone to test their web apps and APIs.
- **Security peers** reading the research and trying the tools.

All of them arrive cold, usually from a link (LinkedIn, GitHub, a CV or a message), and give the site about a minute.

## Product Purpose

The personal portfolio of Sunterresaa Sankar, a penetration tester (Junior Security Consultant at AL AiN IT Consultants; formerly AirAsia via K-Youth, and Merchantrade Asia). After a minute, a visitor should do all three of these (confirmed, equal weight):

1. Trust that the work is real and careful.
2. Look at the tools and research (vapt.console, AEVP).
3. Get in touch (email, LinkedIn, GitHub, resume).

## Positioning

A tester who builds the tooling they wanted, centred on doubt: vapt.console puts a sceptical reviewer between a scanner and an analyst's time, and AEVP counts nothing as a finding unless a deterministic, non-LLM oracle proves it. The site backs its claims with checkable evidence (source links, write-ups, numbers with sample sizes) rather than adjectives.

## Operating Context

- Visitors read on desktop and phone, often between other tabs.
- The site is a static Cloudflare Worker (static assets only) deployed from Git with Workers Builds.
- Content lives in `public/assets/content.js` (findings register, demos, console commands, skills, career trace, timeline); `public/assets/app.js` renders it.

## Capabilities and Constraints

- Current features: a hero with typed terminal lines, a findings register (REG-001 to REG-006), replayable demos, an interactive console with commands, a skills strip, a career trace, a theme switch and a scroll-effect switch, plus contact links and a resume PDF.
- Current technical choices: no build step, no dependencies, no third-party requests at runtime, self-hosted subset fonts, a strict Content-Security-Policy in `public/_headers`, and content edits only in `content.js`.
- **These are today's choices, not fixed rules** (confirmed): design work may change them when that clearly helps. Any change to the security headers (CSP) still needs the owner's consent.
- `data-motion="force"` on `<html>` currently overrides visitors' reduced-motion setting on purpose (see the note in `index.html`).

## Brand Commitments

- Name and callsign: SUNTERRESAA. Project name: phosphor.
- Voice: lowercase, terse, precise, technical; numbers come with their sample sizes; never overclaims. "Authorised targets only. Always."
- Terminology: findings register, REG-### ids, severity, status (live / shipped / closed / ongoing).

## Evidence on Hand

- `public/assets/content.js`: findings, demo scripts, career timeline, skills and certifications.
- `public/assets/cases/vc-*.webp`: vapt.console screenshots (landing, overview, findings, analyzer, reports, retest).
- `public/resume.pdf`, `public/og.png`.
- External: vapt.console live at vapt-ai-assistant.vercel.app; source at github.com/Sr7nyx/vapt-ai-assistant and github.com/Sr7nyx/aevp-range; a Credly badge.
- There are no testimonials, client logos or press. Don't invent any.

## Product Principles

1. Evidence over claims: every claim links to source, a write-up or a number.
2. Serve all three readers in one pass: trust, curiosity and contact all within a minute.
3. The content leads; the interface stays out of its way.
4. Easy to keep up: adding a project should stay a small, contained content edit.
5. Practise what it preaches: a security portfolio should itself be secure and private by default.

## Accessibility & Inclusion

No formal standard has been set yet. There's a skip link already, and a dark colour scheme is declared.

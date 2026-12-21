<div align="center">

# Tomato Tabs

### A Living Optical New Tab & Personal Productivity OS

Crafted with Win 11 Acrylic & Mica optics, Monet wallpaper-adaptive color extraction, solar-term particle physics, a zero-debounce `/` slash command palette, Notion workspace sync, and cloud-native Supabase architecture.

https://github.com/user-attachments/assets/66627637-b57b-4973-8f68-977905b84fd1

<p align="center">
  <a href="https://opensource.org/licenses/Apache-2.0"><img src="https://img.shields.io/badge/License-Apache_2.0-2563EB?style=for-the-badge" alt="Apache 2.0 License" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-18.3-087EA4?style=for-the-badge&logo=react&logoColor=white" alt="React 18.3" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.7" /></a>
  <a href="https://vitejs.dev/"><img src="https://img.shields.io/badge/Vite-6.2-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 6.2" /></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-3.4-0EA5E9?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 3.4" /></a>
  <a href="https://supabase.com/"><img src="https://img.shields.io/badge/Supabase-Enabled-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" /></a>
</p>

<p align="center">
  <a href="https://jiangjiang.cc"><strong>Live Demo</strong></a> ·
  <a href="https://jiangjiang.cc/help/"><strong>User Guide</strong></a> ·
  <a href="https://github.com/jiangjianghong/tomato-tab/issues"><strong>Report Bug</strong></a> ·
  <a href="https://github.com/jiangjianghong/tomato-tab/issues"><strong>Request Feature</strong></a>
</p>

**[ English | [简体中文](README.zh-CN.md) ]**

</div>

---

## Table of Contents

- [Product Vision](#product-vision)
- [Core Capabilities](#core-capabilities)
  - [Optical UI & Monet Dynamic Color](#optical-ui--monet-dynamic-color)
  - [Solar-Term Atmosphere & Surface Physics](#solar-term-atmosphere--surface-physics)
  - [Omnibox Search & Slash Command Palette](#omnibox-search--slash-command-palette)
  - [Productivity Suite & Cloud-Native Core](#productivity-suite--cloud-native-core)
- [Slash Commands & Keyboard Shortcuts](#slash-commands--keyboard-shortcuts)
- [Tech Stack](#tech-stack)
- [System Architecture](#system-architecture)
  - [End-to-End Architecture](#end-to-end-architecture)
  - [Multi-Device Sync & Caching Flow](#multi-device-sync--caching-flow)
  - [Repository Layout](#repository-layout)
- [Quick Start](#quick-start)
  - [Prerequisites & Setup](#prerequisites--setup)
  - [Environment Variables](#environment-variables)
  - [NPM Scripts](#npm-scripts)
- [Deployment & Supabase Setup](#deployment--supabase-setup)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Star History](#star-history)
- [Contributors](#contributors)
- [License](#license)

---

## Product Vision

Most browser start pages are static grids of links. **Tomato Tabs** treats the new tab as a calm, tactile, and deeply engineered personal workspace—combining real-time glass optics, responsive seasonal atmospheres, sub-second keyboard navigation, and zero-friction cloud sync into a single lightweight SPA.

Every detail is tuned for **60 fps steady-state performance**: offscreen Canvas color sampling reuses already-decoded wallpaper elements, pointer specular highlights update only the single element beneath the cursor via `requestAnimationFrame`, pinyin dictionaries lazy-load on first focus, and cloud sync compares lightweight `last_sync` timestamps before transferring payloads.

---

## Core Capabilities

### Optical UI & Monet Dynamic Color

- **Win 11 Acrylic & Mica Design System** — Dual-layer frosted glass surfaces with offscreen-generated micro-grain noise textures (`acrylicEngine.ts`) and cursor-tracking specular highlights, engineered with zero full-screen `mask-composite` passes for crisp 60 fps rendering.
- **Monet Wallpaper-Adaptive Palette** — Samples the current wallpaper (daily Bing high-res, custom uploaded images, or live MP4 video frames) on a `36×36` offscreen Canvas, clusters pixels across 24 HSL hue buckets, and derives light/dark-mode-safe accents, secondary tones, glass tint RGBs, and a 4-swatch preview palette cached for 7 days (`imageColorAnalyzer.ts`). Manual swatch picks seamlessly hand control back from Monet mode.
- **Smart Vignette Overlay** — Automatically samples the upper-center region behind the clock and search bar to decide whether a subtle radial scrim is needed for contrast, with `off` / `always` / `smart` strategies.
- **Depth & Motion** — Frame-rate-independent exponential-damping wallpaper parallax (auto-pauses on focus, mobile, and overlays), `react-parallax-tilt` 3D bookmark cards, and switchable `simple` / `dynamic` spring profiles.
- **4-Mode Theme Engine** — `system`, `on` (always dark), `off` (always light), and `scheduled` (custom overnight window, e.g., `22:00–06:00`), synchronized with cross-midnight transition checks.

### Solar-Term Atmosphere & Surface Physics

- **Year-Round Solar-Term Automation** — Seamless coverage across all 365/366 days with cross-day visibility detection (`solarTerms.ts`):
  | Season | Approximate Window | Atmosphere |
  | :--- | :--- | :--- |
  | Spring | Feb 5 – May 4 | Cherry Blossoms (`cherry`) |
  | Summer | May 5 – Aug 6 | Firefly Glow (`firefly`) |
  | Autumn | Aug 7 – Nov 6 | Falling Leaves (`leaf`) |
  | Winter | Nov 7 – Feb 4 | Snowfall (`snow`) |
- **UI Surface Physics Engine** — Falling snow, petals, and leaves settle, stack, and rest on top of the search bar and bookmark cards (`atmosphereSurfacePhysics.ts`), reacting to search bar spring expansion, typing micro-tremors, 3D card tilt sliding, click shedding, and drag fling.
- **Interactive Slow Motion** — Press and hold any blank area on the canvas to slow particle physics to 10% speed; release to resume smoothly.
- **Graceful Transitions** — Switching atmospheres accelerates exiting particles away while new layers fade in cleanly, and active modals pause particle redraws to preserve frame rates.

### Omnibox Search & Slash Command Palette

- **Full Pinyin & Fuzzy Retrieval** — Powered by lazy-loaded `pinyin-pro` (`pinyinLoader.ts`), matching full pinyin, initials (e.g., `bd` → 百度), substrings, tags, domains, notes, and Levenshtein similarity across bookmarks, Notion workspace items, and AI assistants.
- **Aurora AI Direct Launch** — Built-in catalog of 9 flagship AI tools (ChatGPT, Gemini, DeepSeek, Kimi, Grok, Claude, Xiaomi MiMo, Zhipu GLM, Qwen) with instant inline spotlight cards, draggable custom ordering, and circular/dropdown quick launch layouts.
- **Custom Search Engines & Direct URLs** — Enable/disable built-in engines, add custom `{query}` templates with automatic host favicon lookup, press `Tab` to cycle engines with confetti feedback, or enter any valid URL/`localhost` address for instant navigation.
- **Zero-Debounce `/` Slash Command Palette** — Normal search terms (like typing `workspace`, `settings`, or `tomato`) always perform regular web searches without hijacking. Type `/` to immediately open the command palette (`searchCommands.ts`) with bilingual/alias/pinyin filtering, `Tab` autocompletion, sub-commands, and fallback web search if nothing matches.

### Productivity Suite & Cloud-Native Core

- **Notion Workspace Integration** — Dedicated modal with category sidebar rail, card & list dual views, keyboard navigation, cached favicons, and proxied sync via the `notion-proxy` Supabase Edge Function.
- **Clock & Workday Countdowns** — Customizable time/date components (year, month, day, weekday, seconds) with hover-revealed lunch and clock-out countdowns.
- **Notepad-Style TODOs** — Click the clock (or run `/todo`) to open a ruled-paper task manager supporting up to 30 active items, inline editing, and gravity-driven celebration particles on completion.
- **Daily Poetry & Annual Report** — Cached Hitokoto classical poetry fading in on search focus with offline fallbacks, plus a full-screen snap-scrolling `AnnualReport` visualizing usage milestones, peak active hour, streak days, and top visited card.
- **Smart Multi-Layer Caching & PWA** — Memory + IndexedDB caching for favicons and wallpapers, offline banner detection, and Git-hash-versioned Service Worker updates (`update-sw-version.js`) that keep cached wallpapers decoupled from code releases.
- **Full `/admin` Console** — Role-gated (`admin` / `super_admin`) dashboard covering aggregate analytics, user management (ban/unban), realtime online presence, announcement CRUD, audit logs, and API health monitoring. Admins can only access aggregate metrics, never users' personal bookmarks.

---

## Slash Commands & Keyboard Shortcuts

### `/` Slash Commands

| Command | Aliases (Examples) | Description |
| :--- | :--- | :--- |
| `/todo` | `/td`, `/待办` | Open the TODO modal |
| `/todo <text>` | `/todo 买牛奶`, `/待办:<text>` | Instantly append a new task without opening the modal |
| `/workspace` | `/ws`, `/work`, `/工作空间` | Open the Notion Workspace panel |
| `/settings` | `/set`, `/config`, `/设置` | Open the Settings Studio |
| `/theme` | `/dark`, `/light`, `/主题` | Toggle light/dark, or pass `dark` / `light` / `system` |
| `/monet` | `/color`, `/palette`, `/莫奈` | Toggle Monet wallpaper-adaptive color extraction |
| `/atmosphere` | `/atmos`, `/fx`, `/雪花`, `/樱花` | Switch atmosphere: `auto` · `snow` · `cherry` · `leaf` · `firefly` · `off` |
| `/sync` | `/cloud`, `/同步` | Trigger an immediate cloud sync |
| `/rain` | `/tomato`, `/番茄雨` | Summon the Tomato Rain easter egg |
| `/help` | `/doc`, `/guide`, `/帮助` | Open the full user manual (`/help/`) |
| `/me` | `/author`, `/developer`, `/作者` | View developer info (`/me/`) |

### Keyboard Shortcuts & Gestures

| Key / Gesture | Context | Action |
| :--- | :--- | :--- |
| `Space` | Global (outside inputs) | Focus the search bar (press again while empty to unfocus) |
| `Tab` | Search bar (command mode) | Autocomplete the highlighted `/` slash command |
| `Tab` | Global / search bar (normal mode) | Cycle to the next enabled search engine |
| `↑` / `↓` | Suggestion dropdown / Settings | Navigate items or switch settings tabs |
| `Enter` | Search bar | Execute command, open highlighted result, visit URL, or search |
| `Esc` | Any overlay / dropdown | Dismiss suggestions, clear search, or close modal |
| Hold Left Mouse | Blank home background | Activate 10% particle slow motion |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Core & Build** | React 18.3 · TypeScript 5.7 · Vite 6.2 · `vite-tsconfig-paths` |
| **Styling & Motion** | Tailwind CSS 3.4 · Win 11 Acrylic/Mica CSS · Framer Motion 12 · `react-parallax-tilt` |
| **Interaction & Search** | React DnD (HTML5 Backend) · `pinyin-pro` (lazy-loaded) · Sonner |
| **Routing & State** | React Router DOM 7 · Modular React Contexts (`Transparency`, `SearchEngine`, `Workspace`, `Auth`, `Sync`, `Admin`, `UserProfile`) |
| **Backend & Edge** | Supabase JS 2 · PostgreSQL + RLS · Realtime · Storage · Deno Edge Functions |
| **Quality & CI/CD** | ESLint 9 · TypeScript (`tsc --noEmit`) · Prettier · GitHub Actions → GitHub Pages |

---

## System Architecture

### End-to-End Architecture

```mermaid
flowchart TD
    User(["User Browser"]) -->|HTTPS| CDN["CDN / GitHub Pages / Vercel"]
    CDN --> App["React 18 SPA (Vite 6)"]

    subgraph Client["Client Runtime"]
        App --> Contexts["React Context Store"]
        App --> Optics["Optical & Physics Engines\n(Acrylic, Monet, Surface Physics)"]
        App --> Palette["Omnibox & Slash Command Palette\n(Lazy Pinyin + AI Direct)"]
        Contexts --> Cache["Multi-Layer Local Cache\n(Memory + IndexedDB + LocalStorage)"]
        Cache --> SW["Offline-First Service Worker\n(Version-Decoupled Wallpaper Cache)"]
    end

    subgraph Backend["Supabase Platform"]
        App --> SupaClient["supabase-js Client"]
        SupaClient --> Auth["Supabase Auth (Email / OAuth)"]
        SupaClient --> PG[("PostgreSQL + Row Level Security")]
        SupaClient --> RT["Supabase Realtime"]
        SupaClient --> Edge["Edge Functions (Deno)\nfavicon · wallpaper · notion-proxy · delete-user"]
    end
```

### Multi-Device Sync & Caching Flow

```mermaid
sequenceDiagram
    participant TabA as Browser Tab A
    participant Local as LocalStorage / IndexedDB
    participant BC as BroadcastChannel
    participant Supa as Supabase (PG + Realtime)
    participant TabB as Browser Tab B

    TabA->>Local: Optimistic local write
    TabA->>Supa: Debounced upsert (autoSyncInterval)
    Supa-->>TabA: Persist + return last_sync timestamp
    TabA->>BC: Broadcast synced payload (zero network)
    BC-->>TabB: Instant same-origin state update
    Supa-->>TabB: Realtime push (active foreground tabs only)
    Note over TabB,Supa: On resume/login, probes lightweight last_sync<br/>before downloading full JSON snapshots
```

### Repository Layout

```text
tomato-tab/
├── .github/workflows/deploy.yml   # Automated version bump, SW hash & GitHub Pages CI/CD
├── public/                        # PWA manifest, Service Worker (sw.js), icons & /help manual
├── scripts/
│   ├── run-lint.cjs               # Cross-platform ESLint runner
│   ├── update-sw-version.js       # Injects Git SHA into sw.js & swConfig.ts
│   └── update-version.cjs         # Automated patch version bumper
├── src/
│   ├── components/
│   │   ├── Admin/                 # /admin analytics, users, realtime, logs & system console
│   │   ├── effects/               # Snow, Leaf, CherryBlossom, Firefly, TomatoRain & surface physics
│   │   ├── SearchEngineManager/   # Built-in & custom search engine editor
│   │   ├── Settings/              # Settings Studio shell & 8 modular panels
│   │   ├── Workspace/             # Notion database modal (sidebar, card/list views, keyboard nav)
│   │   ├── AnimatedCat.tsx        # Ambient cat easter egg
│   │   ├── AnnualReport.tsx       # Snap-scrolling usage report
│   │   ├── PoemDisplay.tsx        # Hitokoto poetry widget with cache & offline fallback
│   │   ├── SearchBar.tsx          # Omnibox, AI direct cards & `/` slash command UI
│   │   ├── TimeDisplay.tsx        # Clock, date elements & workday countdowns
│   │   ├── TodoModal.tsx          # Ruled-paper TODO modal with completion particles
│   │   └── WebsiteCard.tsx        # 3D tilt acrylic bookmark card with drag & drop
│   ├── contexts/                  # Auth, Sync, Transparency, SearchEngine, Workspace, Admin, Profile
│   ├── hooks/                     # Cloud sync, data import/export, lazy favicons, stats & layout hooks
│   ├── lib/                       # Acrylic engine, Monet cache, searchCommands, supabaseSync, validator
│   ├── pages/                     # Home, Settings, Admin, AuthCallback, ResetPassword, NotFound
│   ├── styles/acrylic.css         # Win 11 Acrylic/Mica & Monet CSS variable design system
│   ├── types/                     # SearchEngine & Settings TypeScript definitions
│   └── utils/                     # imageColorAnalyzer (overlay + Monet), solarTerms, lazyComponents
├── supabase/
│   ├── functions/                 # favicon-service, wallpaper-service, notion-proxy, delete-user
│   └── migrations/                # Ordered PostgreSQL migrations (synced with remote)
├── supabase_deploy.sql            # Unified one-shot database initialization script
└── vite.config.ts                 # Vite bundler & chunk splitting config
```

---

## Quick Start

### Prerequisites & Setup

- **Node.js** `>= 18.0.0`
- **pnpm** `>= 8.0.0` (recommended)

```bash
# 1. Clone the repository
git clone https://github.com/jiangjianghong/tomato-tab.git
cd tomato-tab

# 2. Install dependencies
pnpm install

# 3. Configure environment variables
cp .env.example .env

# 4. Start the development server (http://localhost:3000)
pnpm dev
```

### Environment Variables

| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_SUPABASE_URL` | For cloud sync | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | For cloud sync | Public Supabase anon/publishable key (protected by RLS) |
| `VITE_SITE_URL` | Optional | Canonical site URL (e.g., `https://jiangjiang.cc`) |

> Note: Running without Supabase credentials still provides full local-only bookmarks, Monet wallpaper colors, slash commands, TODOs, and JSON backups.

### NPM Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start Vite dev server on port `3000` |
| `pnpm run build` | Clean `dist/`, update SW version hash, run client build & copy metadata |
| `pnpm run build:client` | Build production bundle via Vite only |
| `pnpm run update-sw-version` | Sync Git commit SHA into `public/sw.js` and `src/lib/swConfig.ts` |
| `pnpm run lint` | Run cross-platform ESLint across `src/` |
| `npx tsc --noEmit` | Run strict TypeScript type checking |

---

## Deployment & Supabase Setup

<details>
<summary><b>1. Deploy to GitHub Pages (Automated CI/CD)</b></summary>

1. Fork this repository and navigate to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Go to **Settings → Secrets and variables → Actions** and add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Push to `main` (or trigger manually from **Actions**). The workflow in [deploy.yml](.github/workflows/deploy.yml) automatically bumps the patch version, injects the SW hash, builds `dist/`, and publishes to Pages.

> Deploying under a sub-path (e.g., `username.github.io/repo-name`)? Update `base: '/'` in `vite.config.ts` to `base: '/repo-name/'`.

</details>

<details>
<summary><b>2. Deploy to Vercel (Zero Config)</b></summary>

1. Import your forked repository in Vercel (**Add New → Project**).
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Environment Variables.
3. Click **Deploy**.

</details>

<details>
<summary><b>3. Initialize Supabase Database</b></summary>

- **Fresh project**: Copy and execute [supabase_deploy.sql](supabase_deploy.sql) in the **Supabase SQL Editor**. It provisions all tables (`user_profiles`, `user_settings` including `monet_color_enabled`, `user_websites`, stats, announcements, audit logs), RLS policies, and storage buckets in one shot.
- **Existing project upgrade**: Apply the incremental SQL files under `supabase/migrations/` in chronological order (latest: `20261221024918_add_monet_color_enabled.sql`).

</details>

<details>
<summary><b>4. Deploy Edge Functions (Optional)</b></summary>

```bash
supabase functions deploy favicon-service --no-verify-jwt
supabase functions deploy wallpaper-service --no-verify-jwt
supabase functions deploy notion-proxy --no-verify-jwt
supabase functions deploy delete-user
```

</details>

<details>
<summary><b>5. Enable the <code>/admin</code> Console (Optional)</b></summary>

Promote your account directly in Postgres—admin access is enforced strictly by the database `role` column (`user` | `admin` | `super_admin`):

```sql
UPDATE public.user_profiles
SET role = 'super_admin'
WHERE email = 'your-admin@example.com';
```

Then sign in and visit `/admin`. Administrators only see aggregate statistics and operational health metrics—never individual users' bookmark contents.

</details>

---

## Roadmap

- [x] **v0.1 – v0.2**: Dynamic Bing wallpapers, 3D acrylic bookmark cards, Auth & Supabase cloud sync, Notion workspace, PWA offline support
- [x] **v0.3**: Win 11 Acrylic/Mica engine, solar-term surface-physics atmospheres (spring cherry · summer firefly · autumn leaf · winter snow), Monet wallpaper-adaptive color extraction, zero-debounce `/` slash command palette, custom search engines, Settings Studio & `/admin` console
- [ ] **Next**: Built-in Pomodoro focus timer with Web Audio ambient soundscapes synced to current atmosphere
- [ ] **Next**: Cloud-synced TODOs + scratchpad tab & browser `bookmarks.html` one-click import
- [ ] **Future**: Chrome / Edge Manifest V3 extension wrapper & public read-only dashboard sharing (`/s/:slug`)

---

## Contributing

Contributions are warmly welcomed! Please review [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.

1. Fork the repository
2. Create a feature branch (`git checkout -b feat/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: add amazing feature'`)
4. Push to your branch (`git push origin feat/amazing-feature`)
5. Open a Pull Request

---

## Star History

<a href="https://star-history.com/#jiangjianghong/tomato-tab&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=jiangjianghong/tomato-tab&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=jiangjianghong/tomato-tab&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=jiangjianghong/tomato-tab&type=Date" />
  </picture>
</a>

## Contributors

<a href="https://github.com/jiangjianghong/tomato-tab/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=jiangjianghong/tomato-tab" alt="Contributors" />
</a>

---

## License

Distributed under the **Apache 2.0 License**. See [LICENSE](LICENSE) for full details.

<div align="center">

Created with ❤️ by **[Jiang](https://github.com/jiangjianghong)**

[Blog](https://jiangjiang.cc/blog) · [Live Demo](https://jiangjiang.cc) · [Email](mailto:contact@jiangjiang.cc)

</div>

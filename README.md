# IssueForge ⚡

> **A modern bug tracker inspired by Bugzilla's dense, power-user UI, featuring an embedded AI Triage Copilot + pgvector semantic bug relationship graph.**

![IssueForge Banner](https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1200&auto=format&fit=crop&q=80)

---

## 🌟 Primary Highlights

1. **Inline AI Triage Copilot**: Real-time severity assessment, priority recommendation, code ownership assignee suggestion, and transparent justification during bug creation.
2. **pgvector Semantic Duplicate Detection**: Identifies near-duplicate bug reports through vector cosine similarity (e.g. recognizing *"App crashes when I save the profile"* and *"Unexpected termination occurs while saving user information"* as identical failure modes).
3. **Interactive Bug Relationship Graph**: Dynamic D3 force-directed visualization distinguishing AI-suggested relationships (dashed glow with confidence badges) from human-confirmed relationships with 1-click confirmation.
4. **Dense Bugzilla-Style Table**: High information density layout with optimistic inline editing (Status, Priority, Assignee) that autosaves instantly.
5. **Smart Search & Autocomplete**: Rich query syntax (`status:open priority:high assignee:me label:regression votes:>5`).
6. **Visual Boolean Query Builder**: Nested AND/OR condition tree builder with named saved views.
7. **Crowd-Prioritization Voting**: Bugzilla-style live upvoting counter with 1-click sorting.
8. **Power Keyboard Shortcuts**: `c` (create), `/` (search), `j`/`k` (navigate rows), `a` (assign to self), `v` (upvote), `g` (graph), `t` (table), `?` (shortcuts cheatsheet).

---

## 🏗️ Tech Stack

- **Framework**: [Next.js 15](https://nextjs.org/) App Router
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)
- **Database & ORM**: [Supabase](https://supabase.com/) Postgres + [pgvector](https://github.com/pgvector/pgvector) / [Prisma ORM](https://www.prisma.io/)
- **Visualization**: [D3.js](https://d3js.org/) Force Simulation
- **AI & Embeddings**: Multi-provider support (OpenAI `text-embedding-3-small` / Gemini / Anthropic) with zero-config local semantic vectorizer fallback.
- **Deployment**: [Vercel](https://vercel.com/) ready

---

## 🔑 Key Decisions

### Kept from Bugzilla

- **Dense Issue Table**: Modern web tools frequently sacrifice density for whitespace. IssueForge retains Bugzilla’s power-user row density (38px height) so engineers can scan dozens of issues without endless scrolling.
- **Powerful Search Syntax**: Token-based query syntax (`status:`, `priority:`, `assignee:`, `label:`) enables keyboard-first filtering at developer speed.
- **Boolean Query Builder**: Multi-clause AND/OR query groups allow QA leads and triage managers to create precise bug filters for release qualification.
- **Community Voting**: Brings back crowd-signal voting so user impact directly influences prioritization.
- **Keyboard Shortcuts**: First-class keyboard navigation (`c`, `/`, `j`, `k`, `a`, `v`, `g`, `t`, `?`) eliminates mouse fatigue for daily triage routines.

### Reimagined

- **AI Triage Copilot**: Bug triage is historically a manual bottleneck. IssueForge embeds real-time AI triage directly into the creation flow to recommend severity, priority, and assignees with transparent reasoning.
- **Semantic Duplicate Detection (pgvector)**: Traditional keyword search fails when two users describe the same crash using different words. Using vector embeddings and cosine similarity, IssueForge detects semantic equivalence across disparate phrasing.
- **Transparent AI Reasoning**: Avoids "black-box" AI by providing clear, human-readable explanations of why duplicate matches or severity scores were assigned.
- **Bug Relationship Graph**: Replaces static relation lists with an interactive D3 force graph that illustrates complex dependency webs (blocks, caused by, duplicates).
- **Human-Confirmed AI Relationships**: AI suggestions are visually distinct (dashed glowing lines with confidence %) and require a 1-click human confirmation before becoming canonical links.

---

## 🚀 3-Minute Judge Demo Flow

Follow these steps for an optimal walkthrough:

```
1. Open IssueForge Dashboard
   └─ Explore the dense Bugzilla-style table with 15+ pre-seeded realistic bugs.
   └─ Test optimistic inline editing by clicking Status or Priority pills.

2. Create a New Bug
   └─ Press 'c' or click "New Issue".
   └─ Enter: "The app crashes whenever I save my profile."
   └─ Enter description: "When clicking Save on settings, an unhandled exception halts the app."

3. AI Triage Copilot in Action
   └─ Watch the live Copilot calculate Priority: P1 Blocker, Severity: Critical.
   └─ Notice the AI identify #BUG-101 ("Unexpected termination occurs while updating user information")
      with ~91% similarity and detailed reasoning.

4. 1-Click Relationship Confirmation
   └─ Click "Confirm Duplicate of BUG-101".
   └─ Submit the new issue.

5. Interactive Bug Relationship Graph
   └─ Press 'g' or click "Bug Graph".
   └─ See the newly formed edge with the AI confidence percentage badge.
   └─ Test 1-click confirmation or node inspection.

6. Upvoting & Smart Search
   └─ Press 'v' to upvote issues; sort by votes.
   └─ Test search syntax: "status:open priority:blocker".
```

---

## ⚙️ Setup & Local Development

### 1. Prerequisites
- Node.js 18+ or 20+
- npm, pnpm, or bun

### 2. Clone & Install Dependencies
```bash
git clone https://github.com/your-org/issueforge.git
cd issueforge
npm install
```

### 3. Configure Environment Variables
Copy the example environment file:
```bash
cp .env.example .env.local
```

Edit `.env.local` to provide your Supabase and OpenAI API keys (optional — the app includes an embedded zero-config semantic vector engine):
```env
OPENAI_API_KEY="sk-proj-your-openai-api-key"
DATABASE_URL="postgresql://postgres:password@localhost:5432/issueforge"
```

### 4. Supabase & pgvector Database Setup
To configure Supabase with pgvector:
1. Open your Supabase project dashboard -> **SQL Editor**.
2. Run the provided script from `supabase/schema.sql`:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
-- (Full schema and match_issues function provided in supabase/schema.sql)
```

### 5. Run Local Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 6. Build Production Bundle
```bash
npm run build
npm run start
```

---

## 🚢 Vercel Deployment

1. Push your repository to GitHub.
2. Import the project in [Vercel](https://vercel.com/new).
3. Set the Environment Variables (`DATABASE_URL`, `OPENAI_API_KEY`, etc.).
4. Deploy!

---

## 📄 License
MIT License. Built for power users and engineering teams worldwide.

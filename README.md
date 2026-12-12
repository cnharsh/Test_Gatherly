# Gatherly

**From "Let's meet sometime" to "It's happening!"**

Gatherly is an AI-powered group event coordinator. An anchor starts an event, shares one link in a WhatsApp group, and Gatherly turns everyone's dates, budgets and wishes into one plan the group agrees on. It then tracks RSVPs and settles the money.

Guests don't need to sign up or install an app. The anchor gets a private admin link.

## What's in it

**Public site**
- **Landing page** (`/`): city search, occasion chips, Explore by occasion, featured venues and experiences, how it works, features, Explore by city.
- **Explore** (`/explore`, `/x/:id`): group-friendly venue and experience packages, filtered by city, occasion and keywords. A host can start an event from a package or add one to an existing event. These are *sample listings* in `listings.js` until real partners are onboarded.

**Hosts (sign up / log in)**
- **Accounts** (`/signup`, `/login`): email and password (scrypt-hashed), with an HttpOnly session cookie that lasts 30 days.
- **My events** (`/dashboard`): every event you host, with replies, best date and confirmations at a glance.
- **Event dashboard** (`/events/:id`), with these tabs:
  - **Overview:** best date, the budget about 70% are comfortable with, who's priced out, headcount, conflicts, referrals, shortlist → vote → lock.
  - **Venue & plan:** attached venue package, a shared itinerary, and quick polls with live results.
  - **Chat:** a group message board; the host can remove messages.
  - **AI & messages:** the AI coordinator (Claude when `ANTHROPIC_API_KEY` is set, built-in rules otherwise) plus ready-to-send WhatsApp messages.
  - **Money:** dues per confirmed adult, mark who has paid, expenses, settle-up per adult.
  - **Answers:** table, CSV download, remove spam.
  - **Settings:** details, dates and the invite list.
- **Participant referral link**: copy it or send it on WhatsApp from the dashboard header.

**Participants (no account)**
- **Event page** (`/e/:id`): the plan (venue and itinerary), quick polls, the one-minute questionnaire (dates, budget, family, food, fun), voting on the shortlist, "I'm in" once locked, and their contribution.
- **Personal referral link** (`/e/:id?ref=…`) to bring in friends who are missing; the host sees who brought whom.
- **Group chat** after answering.

## Run it

Needs **Node.js 22.5 or newer**. There are no packages to install; it uses Node's built-in SQLite.

```bash
npm start             # http://localhost:3000
npm test              # end-to-end API test of every workflow
```

On first start it creates a demo reunion owned by a demo host. Click **Try the demo** on the home page to open its dashboard, or open the guest page at `/e/demo2012`. Anyone can use the demo, so set `NO_DEMO=1` once you go live with real users.

### Settings (environment variables)

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `DB_PATH` | `./data/gatherly.db` | SQLite file. Use a persistent disk in production. |
| `ANTHROPIC_API_KEY` | *(empty)* | Turns on Claude for the AI coordinator. Without it, the built-in rule-based coordinator is used. |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | Model for the coordinator |
| `NO_DEMO` | *(empty)* | `1` = no demo event and no "Try the demo" login |
| `COOKIE_SECURE` | *(empty)* | `1` = session cookie only over HTTPS (set on any real deployment) |

## Deploy

Any host that runs Node 22 or Docker and gives you a persistent disk will work.

**Docker**
```bash
docker build -t gatherly .
docker run -p 3000:3000 -v gatherly-data:/data -e NO_DEMO=1 -e ANTHROPIC_API_KEY=sk-ant-... gatherly
```

**Render (recommended)**: push this folder to a GitHub repo, then in Render choose **New → Blueprint** and pick the repo. `render.yaml` sets up the web service, a 1 GB disk for the database, HTTPS, the health check and secure cookies. Add `ANTHROPIC_API_KEY` in the dashboard if you want Claude as the coordinator. Disks need a paid instance (Starter).

**Railway / Fly.io**: create a service from the repo with start command `npm start`, attach a volume and set `DB_PATH` to a file on it, and set `COOKIE_SECURE=1`.

**A small VPS**: `npm start` under systemd or pm2, with Caddy or Nginx in front for HTTPS. Back up the `.db` file daily.

## How it's built

```
server.js            HTTP server, JSON API, SQLite storage, live updates (server-sent events), AI coordinator
listings.js          Sample venue and experience packages, cities and occasions
public/engine.js     Consensus engine (stats, shortlist, money, messages, rule-based coordinator), shared by browser and server
public/app.js        Single-page front end: home, create, guest page, organiser dashboard
public/app.css       Styles (light and dark)
test/                End-to-end workflow test
```

### API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/signup` · `/login` · `/logout` · `/demo` | — | Host accounts (session cookie) |
| GET | `/api/auth/me` | cookie | Current host |
| GET | `/api/my/events` | cookie | Host's events with summary stats |
| GET | `/api/meta`, `/api/listings`, `/api/listings/:id` | none | Cities, occasions, venue and experience packages |
| POST | `/api/events` | host | Create event (optionally `listingId`) → `{id}` |
| GET | `/api/events/:id` | optional `x-edit-token` | Guest view of the event, group progress, your own answer |
| PATCH | `/api/events/:id` | host | Edit details, shortlist (`options`), lock (`status`, `locked`), `expenses` |
| GET | `/api/events/:id/admin` | host | Event + all answers |
| POST | `/api/events/:id/responses` | none | New answer → `{id, editToken}` |
| PUT | `/api/events/:id/responses/:rid` | `x-edit-token` | Guest edits own answer / RSVP |
| PATCH | `/api/events/:id/responses/:rid` | host | Mark paid |
| DELETE | `/api/events/:id/responses/:rid` | host | Remove an answer |
| POST | `/api/events/:id/ai` | host | AI coordinator |
| GET/POST | `/api/events/:id/messages` | host or guest `x-edit-token` | Group chat |
| DELETE | `/api/events/:id/messages/:mid` | host | Remove a message |
| GET | `/api/events/:id/stream` | none | Live update notifications (SSE) |

### Security notes
- Hosts sign in with email and password, hashed with scrypt; sessions are random 256-bit tokens stored hashed in the database and sent as HttpOnly, SameSite=Lax cookies (Secure behind HTTPS). Login attempts are rate-limited, and cross-site writes are rejected by an Origin check.
- Only the host who created an event can open its dashboard or change it.
- Each guest gets their own edit token stored in their browser; only they can change their answer.
- All input is whitelisted and length-limited on the server; all output is escaped in the browser; a strict Content-Security-Policy blocks third-party scripts.
- Basic rate limiting on writes (120 per IP per 10 minutes).

## What's next (from the concept note)
- **WhatsApp Business API**: send invites and automatic reminders from the app itself instead of `wa.me` share links.
- **Payments**: collect contributions through a payment partner (UPI collect / payment links) instead of manual "mark paid".
- **Real venue partners**: a partner sign-up and listing manager to replace the sample listings, with booking and commission from the locked plan.
- **Password reset and co-hosts**: email-based reset and inviting a co-organiser to an event.

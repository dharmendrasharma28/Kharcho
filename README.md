# My Expense Tracker

A personal expense tracker that opens from a web link, can be added to an Android or iPhone home screen, and works
offline. Every expense is stored on the device. There is no account, server, analytics or sync.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the address it prints. Offline support is only active in the production build:

```bash
npm run build && npm run preview
```

| Command | What it does |
| --- | --- |
| `npm test` | Runs the automated tests |
| `npm run lint` | Checks code quality |
| `npm run typecheck` | Checks types |
| `npm run build` | Checks types and writes the finished site to `dist/` |

## Put it online

The build is a folder of static files, so any HTTPS host works. HTTPS is required for offline use and installation.

**Netlify Drop (quickest).** Run `npm run build`, open <https://app.netlify.com/drop> and drag the `dist` folder onto it.

**Netlify, Vercel or Cloudflare Pages from GitHub.** Connect the repository, set the build command to `npm run build` and
the output folder to `dist`.

**GitHub Pages.** Push the code. In the repository open *Settings → Pages* and set *Source* to *GitHub Actions*. Then open
*Actions → Deploy to GitHub Pages → Run workflow*. Private repositories need a paid GitHub plan for Pages.

**Keep the same address.** Browsers tie saved data to the web address. If you move the app to another address, it starts
empty: export a backup at the old address first and restore it at the new one.

When you publish a new build, people see an "Update" notice the next time they open the app. Their data is kept.

## Install on a phone

- **Android:** open the link in Chrome, then ⋮ → *Add to Home screen* or *Install app*.
- **iPhone:** open the link in Safari, then *Share* → *Add to Home Screen*.

On iPhone, do this **before** adding expenses. The home screen app and Safari keep separate data.

The same steps are inside the app under *Settings → Put this app on your home screen*.

## Limits to know about

- **Data can be lost.** It exists only in one browser on one device. Clearing site data, removing the app, losing the
  phone or, in rare cases, the browser reclaiming storage will erase it. Export backups regularly.
- **iPhone Safari** can delete a website's data after about seven days without a visit. Home screen apps are not subject
  to that rule, which is another reason to install it.
- **Nothing is encrypted**, neither the stored data nor the exported files.
- **"Last backup"** is the time a backup file was created. The app cannot see whether you kept the file.
- **Changing currency** changes the symbol only. Amounts are not converted.
- **Install buttons vary** by browser and version. The app shows its own *Install now* button only when the browser
  allows it, which iPhones do not.

## How it is built

React, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB), Recharts, Zod and vite-plugin-pwa (Workbox).

```
src/config/app.ts   Product name, colours and file prefix. Change the name here only.
src/lib/            Pure logic: money, dates, reports, validation, backup and CSV
src/db/             Database schema and every read and write
src/hooks/          Live data and browser features
src/components/     Shared interface parts
src/screens/        One file per screen
tests/              Money, date boundaries, reports, topics, backup and CSV
public/             Icons and the script that applies the theme before first paint
scripts/            make-icons.sh regenerates the PNG icons
```

Design decisions:

- **Dates** are calendar days (`YYYY-MM-DD`) with no time, so an expense never moves to another day when the timezone
  changes.
- **Amounts** keep their paise, and totals are added in whole paise to avoid rounding errors.
- **Topics** cannot share a name, ignoring case and spaces. The database enforces this. Archiving hides a topic but keeps
  its history. Deleting a used topic requires moving its expenses to another one.
- **Restoring** checks the whole file before writing, then runs in one transaction, so it either finishes or changes
  nothing. *Add to what is here* is the default.
- **Database changes:** never edit a released version in `src/db/db.ts`. Add the next version with an upgrade step.
- **Privacy:** the built page has a content security policy that blocks connections to any other server.

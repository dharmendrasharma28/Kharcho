# My Expense Tracker

A personal expense tracker that opens from a web link, can be added to an Android or iPhone home screen, and works
offline. Every expense is stored on the device. Backups are files you
export and keep yourself. There is no account, server, sync or analytics.

Also in this folder:

- [Build specification](Expense_Tracker_PWA_Claude_Build_Specification.pdf): the original requirements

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

## Publishing changes

Change the code, push it and publish the new build to the same address. Phones pick it up by themselves:

- The app looks for a new version when it opens, when it returns to the screen and once an hour.
- The new version is applied when the app has just opened or is in the background. If someone is using the app, an
  *Update* button appears instead. It never interrupts an expense being typed.
- Afterwards the app says "App updated. Your data is unchanged." *Settings* shows the version date at the bottom.

An update replaces only the app's files. Expenses are in a separate database that updates do not touch. Two rules keep it
that way:

1. **Never change the web address.**
2. **Never edit an existing `version(...)` in `src/db/db.ts`.** If stored data needs a new shape, add the next version
   below it. `tests/upgrade.test.ts` checks that data from the first release still opens. Run `npm test` before publishing.

## Install on a phone

- **Android:** open the link in Chrome, then ⋮ → *Add to Home screen* or *Install app*.
- **iPhone:** open the link in Safari, then *Share* → *Add to Home Screen*.

On iPhone, do this **before** adding expenses. The home screen app and Safari keep separate data.

The same steps are inside the app under *Settings → Put this app on your home screen*.

## Limits to know about

- **Data can be lost.** It exists only in one browser on one device. Clearing site data, removing the app, losing the
  phone or, in rare cases, the browser reclaiming storage will erase it. Only a backup file can bring it back.
- **Automatic backup file:** on days you add or edit an expense, the first save also puts a backup file in the phone's
  *Downloads*. It stays when the app is removed. Expenses added later that day go into the next file, so tap *Back up now*
  before removing the app. *Settings* can change this to weekly or never. iPhones do not allow silent saving, so the home
  screen shows a reminder and you choose *Save to Files*.
- **Keep a copy off the phone too**, such as in your email. A lost or reset phone loses its Downloads as well.
- **New phone:** copy the newest backup file from the old phone, open the app on the new one and choose *Restore from a backup file*.
- **Starting over:** *Settings → Start fresh* erases everything on the device. It cannot be undone, but backup files you saved
  can still be restored.
- **Nothing is encrypted**, neither the stored data nor the exported files.
- **"Last backup"** is the time a backup file was created. The app cannot see whether you kept the file.
- **Changing currency** changes the symbol only. Amounts are not converted.
- **Install buttons vary** by browser and version. The app shows its own *Install now* button only when the browser
  allows it, which iPhones do not.

## How it is built

Every screen is one phone-width column, also on a computer. React, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB), Recharts, Zod and vite-plugin-pwa (Workbox).

```
src/config/app.ts     Product name, colours and file prefix. Change the name here only.
src/lib/              Pure logic: money, dates, reports, validation, backup and CSV
src/db/               Database schema and every read and write
src/hooks/            Live data and browser features
src/components/       Shared interface parts
src/screens/          One file per screen
tests/                Money, dates, reports, topics, backup, CSV and database upgrades
public/               Icons and the script that applies the theme before first paint
scripts/              make-icons.sh regenerates the PNG icons
```

Design decisions:

- **Dates** are calendar days (`YYYY-MM-DD`) with no time, so an expense never moves to another day when the timezone
  changes.
- **Amounts** keep their paise, and totals are added in whole paise to avoid rounding errors.
- **Topics** cannot share a name, ignoring case and spaces. The database enforces this. Archiving hides a topic but keeps
  its history. Deleting a used topic requires moving its expenses to another one.
- **Restoring** checks the whole file before writing, then runs in one transaction, so it either finishes or changes
  nothing. *Add to what is here* is the default.
- **Privacy:** the built page has a content security policy that blocks connections to any other server.

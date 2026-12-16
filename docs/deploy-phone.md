# 慢慢来 on your phone

The app is a **PWA** (an installable web app). It lives on a free host, Vercel, that rebuilds it
every time `main` changes on GitHub. On the phone you install it once from Chrome; after that it
opens like any app, works offline, and updates itself.

```
your computer ──git push──▶ GitHub (main) ──auto──▶ Vercel builds & hosts ──▶ phone app updates
```

## Why Vercel

- It recognises Vite by itself: no build settings to type.
- The free Hobby plan is meant for personal, non-commercial projects, which is what this is.
- Every pull request gets its own preview link, so you can try a change on the phone before merging.
- `vercel.json` in the repo holds the few settings it needs: never cache the service worker file
  (so updates are found), and cache the build's fingerprinted files forever (they never change).
  The app has no page addresses of its own (the tabs are inside one page), so no redirect rules.

Netlify or Cloudflare Pages would work just as well; nothing here depends on Vercel except
`vercel.json`.

## One-time setup (about 5 minutes)

1. Go to <https://vercel.com/signup> and choose **Continue with GitHub**. Allow Vercel to see
   your repositories (you can limit it to `manmanlai`).
2. On the Vercel dashboard click **Add New… → Project**, find `Bartolome978/manmanlai` and click
   **Import**.
3. Vercel shows *Framework Preset: Vite*, *Build Command: `npm run build`*, *Output: `dist`*.
   Leave everything as it is and click **Deploy**.
4. After a minute you get a link such as `https://manmanlai.vercel.app` (Vercel may add a few
   letters if the name is taken). Open it on the computer to check it works.
5. Optional: **Settings → Git** should show *Production Branch: main*. That is the default.

That's all. From now on:

- **merging a pull request into `main`** → Vercel rebuilds and the site is updated in ~1 minute;
- **opening a pull request** → Vercel comments on it with a *preview* link for just that change.

## Install on Android

1. On the phone, open the Vercel link in **Chrome**.
2. Chrome shows an **Install app** banner, or open the **⋮** menu → **Install app**
   (on some phones: **Add to Home screen → Install**).
3. 慢慢来 appears in the app drawer with the red panda icon. It opens full screen, without the
   browser bar.

Your progress (known words, read texts, quiz scores) is saved **on the phone**, in the app's own
storage. It is separate from the progress on your computer, and it stays when the app updates.
Uninstalling the app or clearing Chrome's site data for the link deletes it.

## How updates arrive

1. You merge a change on GitHub; Vercel publishes the new build.
2. The app looks for a newer version when you open it, when you come back to it, and once an hour
   while it stays open. It downloads in the background.
3. The new version needs one reload, and the app never does that while you're using it (a quiz
   half done would be lost):
   - found before your first tap (usually right after opening) → it reloads at once;
   - otherwise a note says **新版本 · New version ready** with a **Reload** button, and the app
     also reloads by itself the next time you come back to it after a break of 5+ minutes.
4. After the reload it shows **新版本 · New version loaded**.

No reinstalling. If the phone is offline, the app opens the version it already has.
If an update ever seems stuck, close the app fully (swipe it away) and open it again.

## Trying it on your computer

```sh
npm run build
npm run preview
```

Then open <http://localhost:4173>. The service worker (offline + updates + Install button) only
exists in this **build** version. `npm run dev` (port 5173) is for editing: it reloads instantly but
has no service worker, so it is not installable and does not work offline.

## What the hosted app does not have

The host only serves files; it runs no code of yours. Everything that needs your computer stays
on your computer:

- `npm run reader:fetch` (fetches articles and calls `claude -p` with your subscription) runs only
  on the computer. The web app never calls Claude.
- The full local articles in `src/data/local/articles/` (with the original excerpts) are
  gitignored and are **never included in a build**, not even one made on your computer. Only
  `npm run dev` reads them.
- In the hosted app, Reading > Interest reader appears only once there are published articles
  (below). Published articles show the adapted text, its quiz and a link to the original, and no
  "Original" tab.

## Interest reader on the phone: the plan

Goal: **computer generates → commit JSON (adapted text + metadata + original URL only) → host
redeploys → phone reads.**

### Already in place (this pull request)

- **Reading side.** The app reads every `src/data/published/articles/*.json` file into every
  build. Each file is one article: `id`, `source`, `sourceName`, `url` (the original),
  `title_original`, `published`, `fetched`, `coverage_raw`, `coverage_final`, `title`, `english`,
  `paragraphs` (the adapted text), `glossary`, `questions`, `newWords`, `names`. No `original`.
- **Publishing step.** `npm run reader:publish` copies the local articles into that folder,
  keeping only the fields above (an allowlist, so any new private field stays private unless it
  is added on purpose) and dropping glossary words that only appear in the original.
- **Copyright check.** An adapted text that copies the original is still the original, so
  `reader:publish` refuses an article whose adapted text, quiz or new-word list shares a run of
  **15 or more characters** with an original sentence, or when more than **10%** of the adapted
  text is copied (runs of 8+ characters). It prints the copied bit and publishes the others.
  `reader:fetch` now tells Claude to rewrite every sentence (never copy one), checks the same
  thing right after adapting, asks for one rewrite of copied sentences, and drops the article if
  it still copies. To adapt a saved article again: `npm run reader:fetch -- --redo <id>`.
- **Picking articles.** `<id>` is the file name in `src/data/local/articles/` without `.json`
  (e.g. `2026-12-03-bbc-ck4gnjx4xee0o`). An id that doesn't exist is reported, not skipped silently.

### Manual run (works today)

```sh
npm run reader:fetch          # on your computer: fetch + adapt with claude -p
npm run dev                   # read them locally, with the originals; pick the good ones
npm run reader:publish -- 2026-12-16-bbc-abc123 2026-12-16-sspai-456789
                              # phone-safe copies of the ones you picked (no ids = all of them);
                              # any that copy the original are refused: --redo them or leave them out
git checkout -b reader/2026-12-16
git add src/data/published/articles
git commit -m "Reader: articles for 2026-12-16"
git push -u origin HEAD       # open a PR, glance at the Vercel preview, merge
```

After the merge, Vercel rebuilds and the phone gets the articles on its next update.

### Scheduled run (follow-up)

Because `claude -p` uses your subscription login, generation has to happen on your computer, not
in GitHub Actions. The follow-up would be:

1. A small script, `scripts/reader/daily.mjs`, that runs fetch → publish → commits to a branch
   `reader/<date>` → pushes → `gh pr create` (or pushes straight to `main` if you prefer no review).
2. Windows **Task Scheduler** runs it once a day (`node scripts/reader/daily.mjs` in this folder),
   only when you are logged in, so `claude` is signed in.
3. Optional: a size cap (e.g. keep only the newest 30 published articles) so the build stays small.

Things to decide then: review each batch in a PR or publish straight away, and how many articles
a day.

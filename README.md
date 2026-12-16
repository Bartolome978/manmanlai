# manmanlai
慢慢来 is my personal solution to track my progress in Chinese and stay accountable with my language learning objectives. The final product will include flaschards, practice exercises, Chinese culture and Chinese media content

## On your phone

The app installs on Android as a web app (PWA) and updates itself when `main` changes. Setup, install and update steps: [docs/deploy-phone.md](docs/deploy-phone.md).

## Textbook texts (personal use only)

The official HSK 5 textbook texts are for the owner's personal use only. They must not be used if the app ever becomes a marketed product.

This repository is public, so no textbook text belongs in it. The texts in the Reading tab are original ones written for this app.

## Interest reader (local articles)

`npm run reader:fetch` fetches recent articles (BBC 中文, 少数派, 澎湃 财经, 澎湃 生活), has Claude rewrite an excerpt of each to at least 90% New HSK 1-4 words, and saves the lessons to `src/data/local/articles/`. That folder is gitignored: the articles are copyrighted, so they stay on this computer and are never committed or deployed. Open them with `npm run dev`, Reading > Interest reader. A build never includes them.

`npm run reader:publish` makes phone-safe copies in `src/data/published/articles/` (adapted text, quiz and a link to the original; no original text; articles whose rewrite copies 15+ characters of the original are refused). `npm run reader:publish -- <id>` publishes only the ones you pick. Those are committed and appear in the hosted app. See [docs/deploy-phone.md](docs/deploy-phone.md).

- Claude is called through Claude Code (`claude -p`, your subscription login). Set `CLAUDE_BIN` if `claude` is not on the PATH. With `ANTHROPIC_API_KEY` set (or `--api`), it uses the Anthropic API instead.
- Options: `--model haiku|sonnet|opus` (default sonnet), `--count 4`, `--sources bbc,sspai,thepaper_fin,thepaper_life`, `--redo <id>,<id>` (adapt saved articles again). Defaults are in `scripts/reader/config.json`.

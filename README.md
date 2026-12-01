# MicroV

Personal finance tracker: bank SMS in, four buckets out (Emergency, Investments, Expenses, Luxury).
Expo / React Native, all data stored on the phone.

## Run as a web app (no Mac, no Apple Developer account)

```bash
npm install
npx expo export --platform web   # writes the static site to dist/
```

Pushing to `main` publishes the site to GitHub Pages automatically (`.github/workflows/deploy.yml`;
in the repository, Settings → Pages → Source must be "GitHub Actions"). Open the address in Safari on the iPhone.

Data is kept in that browser on the phone; nothing is stored on the host and the repository holds no personal figures.
The personal plan is loaded once with a setup link (`<site>/#setup=<plan>`) or Settings → Import.
Always use it in Safari itself: a Home Screen icon keeps a separate copy of the data, and the Shortcut opens Safari.

```bash
npm test            # parser, budget maths and SMS ingestion tests
npm run typecheck
```

## How SMS becomes a transaction

`src/sms/parser.ts` reads Emirates Islamic Arabic alerts (card payment, incoming transfer,
online-banking transfer) and the xCube deposit notice. `smsToAction` in `src/store.tsx` then applies the rules:

| Message | Result |
| --- | --- |
| Card payment | Categorised by merchant, updates the current account balance |
| Incoming transfer to the current account | Income |
| Online-banking transfer, either account | Updates that account's balance; ignored for budgeting (the SMS does not say where it went), recategorise in Logs |
| "Mark as given" on Home | Logs the monthly deposit to father (the emergency fund) |
| xCube "deposited" notice, card payment at XTB | Investing (never counted twice) |

Correcting a category in the app teaches it that merchant for next time.

## Shortcut

Shortcuts → Automation → Message → Sender `EI SMS` → Run Immediately →
`URL Encode` (Shortcut Input) → `Open URLs`: `https://<your-site>/#sms=<encoded text>`. Repeat for the xCube sender.
The text after `#` stays in the browser and is never sent to the host. Settings in the app shows the exact link.

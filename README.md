# THE LAST HUMANS

*The internet died years ago. Nearly everybody you talk to is a bot. We're counting who's left.*

A Solana memecoin launchpad inside a real-time multiplayer 3D city. Every coin is a tower. Every lit window is a real wallet that traded it: **warm if it trades like a person, cold and blinking if it trades like a machine**. On the way in there is a road sign: WELCOME TO THE INTERNET, POPULATION 7. The number is live.

The story, the city and Human #1 are fiction, and the site says so. The coins, the trades and the visitors are real. The human score is an estimate and is always called one. Keep all of that clear in anything you add.

The version before this one, THE DEEP END, is on the `the-deep-end` branch.

## Try it

```
npm install
npm run dev
```

Open http://localhost:3000. `npm run dev` adds example coins (marked EXAMPLE, devnet only) and lets any password into `/admin`. Open a second browser to see yourself walk past. Delete the `data` folder to start over.

**Controls:** in the skyline, drag to turn, scroll or pinch to move closer, tap a tower to open it. On the street, WASD or the left thumb to walk, drag to look, tap a person to find out whether they're real.

## How it works

| Part | What it really does |
|---|---|
| Human score | `server/human.js` gives each wallet points for launch-block buys, quick flips, even timing, repeated amounts, bursts, and buying in the same instant as others. The score is the share of wallets without many points. It needs eight wallets |
| Check any coin `/check` | Reads the last 70 or so transactions of any mainnet coin and scores it the same way. Results get their own link and card |
| The test | Four beats, then twelve taps by yourself. People drift by a few dozen milliseconds and simple scripts don't. It is a game, not security |
| Population | Everybody who passed and has been here in the last day, plus one. The log explains the one |
| Other people | Everybody's position is sent about once a second. The bots are worked out from the clock, so every page shows the same crowd without sending anything |
| Echoes | The last 45 seconds or so of a counted visitor's real walk, replayed later and labelled when tapped |
| Roll call | On the hour every bot stops and turns round, and for one minute anybody counted can answer. The numbers are kept on `/census` |
| Living in a tower | Each human can live in one tower, and their window lights. Signing a free message with a wallet that holds the coin turns it gold |
| Roof signs | The wallet that launched a coin can put 32 characters on its roof, once every ten minutes |
| The log | Eight entries by Human #1. They open at 0, 5, 15, 40, 100, 250, 600 and 1,500 people counted. A closed entry is never sent to the browser |

Other pages: `/towers` (everything as a plain list), `/build` (the launcher), `/rules` (what each number means), `/admin` (the office).

## Put it on Railway

1. New Project, Deploy from GitHub repo, `sshrader/Degen4`. The build and start commands are in `railway.json`.
2. Add a **volume** mounted at `/data`. Without it, coins, pictures and everybody's numbers are lost on every deploy.
3. Add the variables below, then Settings, Networking, Generate Domain.
4. Set `PUBLIC_URL` to that address.

To test: `ADMIN_TOKEN` (a long random password), `DEMO=1`, `PUBLIC_URL`. It runs on devnet unless you say otherwise.

To go live: remove `DEMO`, set `CLUSTER=mainnet`, `RPC_URL` and `PLATFORM_ID`, and set `CITY=closed` until you open it from the office. Launch your own coin from the office first: it becomes the first tower, in the middle.

| Variable | Meaning |
|---|---|
| `ADMIN_TOKEN` | Unlocks the office. Without it the office is locked |
| `ADMIN_OPEN` | `1` lets any password into the office. For your own machine only |
| `CLUSTER` | `mainnet`, anything else is devnet |
| `RPC_URL`, `DEVNET_RPC_URL` | Private RPC addresses, kept on the server. The public ones rate-limit. Holder counts need a Helius address |
| `CHECK_RPC_URL` | Mainnet RPC used only by `/check`. Defaults to `RPC_URL`, else the public one, which often refuses. Each check costs about 70 calls |
| `PUBLIC_URL` | The site's https address, used in coin metadata and link previews |
| `DEMO` | `1` adds the example coins. Ignored on mainnet |
| `CITY` | `closed` starts with building closed: people can walk and be counted, no coins show, nobody can launch. The office's own setting wins once you use it |
| `TOKEN_CA`, `TOKEN_SYMBOL` | The site's own coin (the first tower). If unset, it is the first coin `FOUNDER_WALLET` launches here, else the first coin launched from the office |
| `FOUNDER_WALLET` | See above |
| `LOG` | Opens log entries by hand, 1 to 8, for previews. Remove it before going live |
| `PLATFORM_ID`, `DEVNET_PLATFORM_ID` | Your LaunchLab platform account. Create it in the office under Fees |
| `PLATFORM_WALLET` | Gets the site's share of pump.fun creator fees. Defaults to `C8BdBLW1GdnCR86nSpcfRMbshvHqwKq9qSTTdSn71AeV` |
| `PUMP_PLATFORM_BPS` | That share in basis points. Default 100 (1%), at most 1000 |
| `PUBLIC_LAUNCH` | `off` stops visitors launching |
| `CHECK`, `ROOFS` | `off` switches off checking other coins, or roof signs |
| `PINATA_JWT`, `PINATA_GATEWAY` | Pins coin pictures and metadata to IPFS. Without it they are served from `/data` |
| `DATA_DIR` | Where data is kept. `/data` if it exists |

## How a launch works

The launch code comes from degen3 and works the same way. The visitor signs a free message, the server saves the picture and details, and the browser builds the launch on pump.fun or Raydium LaunchLab. Before anything is signed, `src/launch/guard.js` and `guard-pump.js` refuse any transaction that does more than launch this one coin, spend up to the first buy and set the fee split shown on the form. It is dry run, approved in the wallet, and sent. The server then reads the launch back from the chain before it puts up a tower.

## Where things are

| Path | What |
|---|---|
| `shared/plan.js` | The street plan and the bot crowd. Used by the server, the page and the tests |
| `server/human.js`, `tap.js`, `city.js` | The human score, the test, and who is here. No network. The numbers to tune are at the top of each |
| `server/log.js` | The story |
| `server/index.js` | Routes, the live stream, checking coins, the office |
| `server/launch.js`, `chain.js`, `live.js` | The launch pipeline and the chain |
| `src/city/` | The 3D page: `world.js` (sky, streets, towers, signs), `people.js`, `test.js`, `sound.js` (every sound made in code), `main.js` |
| `src/pages/` | Launch form, list, checker, census, office |
| `assets/`, `tools/make-atlas.py` | Share card picture and lettering |

`npm test` runs the score, city, live feed and server tests. `npm run test:guard` checks the pre-signing guards against the real SDKs.

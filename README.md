# THE DEEP END

Summer 1986. Three kids find something at the bottom of an empty motel pool. They throw it a quarter. It grows an eye.

A Solana memecoin launchpad with one creature in it, shared by everybody on the site. **Launching a coin is feeding it.** Everyone watches the coin drop in and get swallowed, then a new eye opens with that coin's picture as the iris.

The creature, the motel and the notebook are fiction, and the site says so. The coins are real memecoins with no promises attached. A sleeping eye changes nothing about its coin. Keep all of that clear in anything you add.

## Try it

```
npm install
npm run dev
```

Open http://localhost:3000. `npm run dev` feeds it example coins (marked EXAMPLE, devnet only) and lets any password into `/admin`. `$NAP` and `$SOCK` start asleep and `$INBOX` nods off within the hour. Delete the `data` folder to start over.

**Controls:** the mouse is your flashlight, drag walks around it, the wheel moves closer, a click opens an eye or pokes the skin. On a phone, drag to move the light, pinch and drag with two fingers to move, tap an eye.

## How it works

| Part | What it really does |
|---|---|
| Eyes | One per coin. Bigger as the bonding curve fills. A graduated coin's eye grows out on a stalk |
| Awake or asleep | A trade opens an eye wider (buy or sell, any size, one wallet once per ten minutes). After a day of quiet it shuts. A trade wakes it, or a flashlight held on it: three minutes alone, less together |
| Flashlights | Every visitor's beam is live for everybody else, and the eyes follow them |
| The body | Its shape and colours come from `sha256(previous + coin address)`, chained over every coin in the order it was fed. The pool rules page lets anybody work it out again in their own browser |
| Speech | A small Markov chain over the names and descriptions of coins, plus what creators taught it. No outside AI, no key, no cost. Words about money are dropped, so nothing it says reads as advice. Each line has its own link and preview card at `/said/<id>` |
| Talking to it | Visitors pick a word it already knows and it answers. Nobody can type words into it |
| Teaching it | The wallet that launched a coin can sign a free message and teach it one sentence an hour |
| Throwing things | Six items. It keeps a true count |
| Depth | Each coin weighs 1, up to 2 more as its curve fills, 4 more on graduation. The first eye counts five times. The depth marks on the pool wall are the progress bar, from 10 ft down to the edge |
| Notebook `/notebook` | Nine pages. One opens at 9, 8, 7, 6, 5, 4, 2 and 0 ft, and stays open. A closed page is never sent to the browser |

Other pages: `/eyes` (everything as a plain list, for anybody who can't or won't use the 3D view), `/feed` (the launcher), `/rules` (exactly what the site does), `/admin` (the office).

**The office** opens and closes the pool or sets an opening time, puts up notices, makes it speak, takes back a line, makes it forget a word, mutes a creator, launches, removes coins, collects fees and writes posts for X.

## Put it on Railway

1. New Project, Deploy from GitHub repo, `sshrader/Degen4`. The build and start commands are in `railway.json`.
2. Add a **volume** mounted at `/data`. Without it, coins and pictures are lost on every deploy.
3. Add the variables below, then Settings, Networking, Generate Domain.
4. Set `PUBLIC_URL` to that address.

To test: `ADMIN_TOKEN` (a long random password), `DEMO=1`, `PUBLIC_URL`. It runs on devnet unless you say otherwise.

To go live: remove `DEMO`, set `CLUSTER=mainnet`, `RPC_URL` and `PLATFORM_ID`, and set `POOL=closed` until you open it from the office. Launch your own coin from the office first: it becomes the first eye.

| Variable | Meaning |
|---|---|
| `ADMIN_TOKEN` | Unlocks the office. Without it the office is locked |
| `ADMIN_OPEN` | `1` lets any password into the office. For your own machine only |
| `CLUSTER` | `mainnet`, anything else is devnet |
| `RPC_URL`, `DEVNET_RPC_URL` | Private RPC addresses, kept on the server. The public ones rate-limit. Holder counts need a Helius address |
| `PUBLIC_URL` | The site's https address, used in coin metadata and link previews |
| `DEMO` | `1` adds the example coins. Ignored on mainnet |
| `POOL` | `closed` starts the pool closed: people can look, no coins show, nobody can feed it. The office's own setting wins once you use it |
| `TOKEN_CA`, `TOKEN_SYMBOL` | The site's own coin (the first eye). If unset, it is the first coin `FOUNDER_WALLET` launches here, else the first coin launched from the office |
| `FOUNDER_WALLET` | See above |
| `SLEEP_HOURS` | Hours for a quiet eye to fall asleep. Default 24. Try `0.2` to watch it happen |
| `PAGES` | Opens notebook pages by hand, 1 to 9, for previews. Remove it before going live |
| `PLATFORM_ID`, `DEVNET_PLATFORM_ID` | Your LaunchLab platform account. Create it in the office under Fees |
| `PLATFORM_WALLET` | Gets the site's share of pump.fun creator fees. Defaults to `C8BdBLW1GdnCR86nSpcfRMbshvHqwKq9qSTTdSn71AeV` |
| `PUMP_PLATFORM_BPS` | That share in basis points. Default 100 (1%), at most 1000 |
| `PUBLIC_LAUNCH` | `off` stops visitors launching |
| `SPEECH`, `TEACH`, `SOUND` | `off` switches off its speech, creators teaching it, or all sound |
| `PINATA_JWT`, `PINATA_GATEWAY` | Pins coin pictures and metadata to IPFS. Without it they are served from `/data` |
| `DATA_DIR` | Where data is kept. `/data` if it exists |

## How a launch works

The launch code comes from degen3 and works the same way. The visitor signs a free message, the server saves the picture and details, and the browser builds the launch on pump.fun or Raydium LaunchLab. Before anything is signed, `src/launch/guard.js` and `guard-pump.js` refuse any transaction that does more than launch this one coin, spend up to the first buy and set the fee split shown on the form. It is dry run, approved in the wallet, and sent. The server then reads the launch back from the chain before it grows an eye.

## Where things are

| Path | What |
|---|---|
| `shared/body.js` | Size, genome, skin and where eyes grow. Used by the server, the page and the tests |
| `server/pool.js` | Eyes, sleep, weight, flashlights. Pure simulation with no network. The numbers to tune are at the top |
| `server/mouth.js` | How it talks, and the words it refuses |
| `server/notebook.js` | The story |
| `server/index.js` | Routes, the live stream, the office |
| `server/launch.js`, `chain.js`, `live.js` | The launch pipeline and the chain |
| `src/pool/` | The 3D page: `creature.js`, `set.js` (the pool and motel, every texture drawn in code), `things.js` (what gets thrown in), `sound.js` (every sound made in code), `main.js` |
| `src/pages/` | Launch form, list, notebook, office |
| `assets/`, `tools/make-atlas.py` | Share card pictures and lettering |

`npm test` runs the creature, speech, live feed and server tests. `npm run test:guard` checks the pre-signing guards against the real SDKs.

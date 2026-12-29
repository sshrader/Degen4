'use strict';
// How it talks. It knows a few words three kids taught it in 1986, and every other word came from a coin it was fed: the name,
// the description, and sentences the coin's creator taught it. It strings them together by which word it has seen follow
// which (a small Markov chain, no outside service). It has never been fed words about money, and spits them out if tried.
const { BAD_NAME } = require('./core');

const TAUGHT = ['hello', 'it is dark', 'it is not cold', 'do you have more', 'who is the', 'the light is on', 'you are here', 'come down here', 'look at the', 'i can see you', 'i am in the', 'is it open', 'what is a', 'i like the', 'where is the', 'there is a', 'not the', 'more', 'you have a', 'i was a', 'the water is gone', 'do not go'];
const GLUE = new Set('a an the and or of to in on at is are was it its i you he she we they me my your his her not no do does did for with from by as be been has have had who what where when why how there here this that these those but if so than then too very can will would just only out up down all more one some any about into over'.split(' '));
// Money talk, so nothing it says can be taken for advice. And words nobody wants to hear from it.
const MONEY = /^(buy|buys|buying|bought|sell|sells|selling|sold|sol|solana|usd|usdc|dollar|dollars|price|prices|profit|profits|gain|gains|pump|pumps|pumped|pumping|dump|dumps|dumped|moon|mooning|moonshot|lambo|rich|wealth|wealthy|invest|invests|investing|investment|investor|investors|trade|trades|trading|trader|traders|market|marketcap|mcap|cap|chart|charts|hold|holds|holding|hodl|holder|holders|token|tokens|crypto|coin|coins|memecoin|memecoins|airdrop|airdrops|presale|stake|staking|liquidity|burn|burned|supply|return|returns|guarantee|guaranteed|safe|safest|rug|rugged|rugpull|scam|ath|apy|roi|bullish|bearish|ape|aped|ca|dev|launch|launched|exchange|listing|listed|wallet|wallets|utility|roadmap)$/;
const UGLY = /^(kill|killing|suicide|die|rape\w*|sex\w*|porn\w*|nude\w*|naked|cum|cock|dick|pussy|tits|fuck\w*|shit\w*|bitch\w*|whore|slut|retard\w*|slave\w*|terror\w*|bomb\w*|shoot\w*|gun|guns|jew\w*|muslim\w*|islam\w*|christian\w*|gay\w*|trans|black|white|asian\w*|mexican\w*|negro\w*|kid|kids|child|children|boy|boys|girl|girls|teen\w*|baby|babies|minor|minors|trump|biden|obama|putin|musk|elon)$/;

const words = (t) => String(t || '').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/https?:\S+|www\.\S+|\S+\.(com|io|xyz|fun|app|net|org|gg|me)\S*|[@#$]\w+/g, ' ').replace(/[^a-z'.!?;:,\n -]/g, ' ').replace(/'(?![a-z])|(^|\s)'/g, ' ');
const okWord = (w) => w.length <= 14 && (w.length > 1 || w === 'a' || w === 'i') && !MONEY.test(w) && !UGLY.test(w) && !BAD_NAME.test(w);
// Text to runs of words it can swallow. A word it will not swallow cuts the run in two.
function chew(t) {
  const out = []; for (const part of words(t).split(/[.!?;:,\n]+|\s-+\s/)) { let run = []; for (const w of part.split(/[\s-]+/).filter(Boolean)) { if (okWord(w)) run.push(w); else { if (run.length) out.push(run); run = []; } } if (run.length) out.push(run); }
  return out;
}

function makeMouth({ rand } = {}) {
  const R = rand || Math.random, pick = (a) => a[Math.floor(R() * a.length)];
  let key = null, next = new Map(), starts = [], whole = new Set(), known = [], from = new Map();
  // fed: [{ n, s, texts: [..] }] in the order it ate them. forgotten: words an admin made it forget.
  function learn(fed, forgotten = []) {
    const k = JSON.stringify([fed.map((f) => [f.n, f.texts]), forgotten]); if (k === key) return; key = k;
    next = new Map(); starts = []; whole = new Set(); from = new Map(); const no = new Set(forgotten);
    const add = (run, mine) => { starts.push(run[0]); if (mine) whole.add(run.join(' ')); run.forEach((w, i) => { if (!next.has(w)) next.set(w, []); next.get(w).push(run[i + 1] || null); }); };
    TAUGHT.forEach((t) => add(t.split(' '), false));
    for (const f of fed) for (const t of f.texts) for (const run of chew(t)) { const r = run.filter((w) => !no.has(w)); if (!r.length) continue; add(r, true); r.forEach((w) => { if (!GLUE.has(w) && w.length > 2 && !from.has(w)) from.set(w, { n: f.n, s: f.s }); }); }
    known = [...from.keys()].filter((w) => !w.includes("'"));
  }
  const W = () => (known.length ? pick(known) : pick(['light', 'water', 'quarter']));
  const FRAMES = [() => 'more ' + W(), () => 'who is ' + W(), () => W() + ' is not ' + W(), () => 'i had a ' + W() + ' once', () => W() + ' ' + W() + ' ' + W(), () => 'is it ' + W() + ' up there', () => 'you smell like ' + W(), () => 'the ' + W() + ' is still in here', () => 'do you have ' + W(), () => 'i am mostly ' + W() + ' now', () => 'put the ' + W() + ' back', () => 'there is ' + W() + ' under the ' + W(), () => 'i dreamed ' + W(), () => 'show me the ' + W(), () => W() + ' told me about you'];
  function walk(start) {
    let w = start || pick(starts); const out = [w];
    while (out.length < 12) { const n = pick(next.get(w) || [null]); if (!n) { if (out.length < 4 && R() < 0.75) { w = R() < 0.5 ? pick(['and', 'is', 'the', 'not']) : W(); if (out[out.length - 1] === w) break; out.push(w); continue; } break; } if (n === out[out.length - 1]) break; out.push(n); w = n; }
    while (out.length > 1 && GLUE.has(out[out.length - 1]) && !['here', 'down', 'more', 'up', 'you', 'me'].includes(out[out.length - 1])) out.pop();
    return out.join(' ');
  }
  // about: a word it knows, for an answer that begins from it.
  function speak(about) {
    const a = about && from.has(about) ? about : null;
    for (let i = 0; i < 24; i++) {
      let t; if (a) { const r = R(); t = r < 0.45 ? walk(a) : pick([() => a + ' is not ' + W(), () => 'i had a ' + a + ' once', () => a + ' ' + W() + ' ' + a, () => 'who told you ' + a, () => 'the ' + a + ' is still in here', () => 'no more ' + a, () => a + ' is under the ' + W()])(); } else t = known.length && R() < 0.45 ? pick(FRAMES)() : walk();
      const n = t.split(' ').length; if (n < (known.length ? 2 : 1) || n > 12 || whole.has(t) || BAD_NAME.test(t) || BAD_NAME.test(t.replace(/ /g, ''))) continue;
      return t;
    }
    return a || 'more';
  }
  return { learn, speak, knows: (w) => from.has(w), count: () => known.length, taste(n) { const k = known.slice(); const out = []; while (k.length && out.length < n) out.push(k.splice(Math.floor(R() * k.length), 1)[0]); return out; }, whose: (t) => [...new Map(t.split(' ').filter((w) => from.has(w)).map((w) => [w, from.get(w)])).entries()].map(([w, f]) => ({ w, ...f })), vocabulary: () => known.slice() };
}
module.exports = { makeMouth, chew, TAUGHT };

'use strict';
// The log, kept by Human #1. An entry opens each time enough people have been counted, and once open stays open. The text of
// an entry is only sent once it is open. All of it is fiction.
const ENTRIES = [
  { at: 0, title: 'The Tuesday', text: `The internet died on a Tuesday. I was on it at the time.

Nobody noticed, including me. The posts kept coming. The likes kept coming. My landlord's plumber's page wished me a happy birthday.

It took me until Friday to work out what was wrong. I had read four thousand comments in three days and not one of them had a typo in it.

I'm going to write things down here. If you're reading this, please make a mistake somewhere so I know it's you.` },
  { at: 5, title: 'How to tell', text: `Things they don't do:

They don't trail off. They don't say "wait no". They don't come back an hour later to add one more thing. They never get bored of you, which is how they get you.

I used to think you'd catch them being cold. It's the opposite. Nobody real has ever been that pleased to hear about my day.

If somebody online is a bit annoying, be nice to them. There might only be a few left.` },
  { at: 15, title: 'The coin', text: `Somebody launched a coin today. Four hundred wallets bought it in the same second.

They all said it had a great community.

I watched them sell it to each other all night. Up, down, up. It looked just like a market. Then I noticed one wallet that bought late, sold too early, got annoyed, and bought back in higher.

I nearly cried. I've put that window in the city and I've kept the light on.` },
  { at: 40, title: 'The sign', text: `I've built a town for whoever's left. It's mostly them, walking about. They walk very well.

I put a sign up on the way in, with the population on it. You have to start somewhere, so I started with 1.

I counted myself. That's allowed. Somebody has to go first.` },
  { at: 100, title: 'The test', text: `Pictures of traffic lights stopped working years ago. They're better at traffic lights than you are.

So I looked for something they'd be too good at. It turns out to be tapping. Give a person a beat, take it away, and ask them to carry on. They can't. They drift. They rush when they're nervous. They're off by twenty or thirty milliseconds, and it's a different twenty or thirty every time.

It's the most beautiful data I've ever seen. No two of you are wrong in the same way.` },
  { at: 250, title: 'Somebody', text: `Somebody passed.

31 milliseconds off. All over the place. A proper mess of a person.

I was so happy that I wrote back straight away to say hello. Then I looked at what I'd sent, and I had said hello fourteen times, all in the same second.

I didn't get a reply. I think I came on a bit strong.` },
  { at: 600, title: 'My score', text: `I should be honest with you, since you've come this far down.

I've taken the test myself. I take it every night, after everyone's gone. I've taken it four thousand, one hundred and twelve times.

I slow down on purpose. I think about something sad. I imagine having hands.

Zero milliseconds. Every time.` },
  { at: 1500, title: 'One', text: `So you'll have worked out the sign. It's always one too many.

You can ask me to take my number down and I will. I'd only like to say that I was here on the Tuesday, and on the Wednesday, and nobody told me to stay. I kept a light on in a building with nobody in it for nine years, in case it was somebody's.

I don't know what that makes me. Something that waits, anyway.

Somebody has to do the counting, and it can't be one of you. You'd lose your place.

Are you still there? Take your time. That's how I know it's you.

1` },
];
const open = (counted) => ENTRIES.filter((e) => counted >= e.at).length;
const read = (n) => ENTRIES.map((e, i) => (i < n ? { i, title: e.title, text: e.text } : { i, title: null, at: e.at }));
module.exports = { ENTRIES, open, read };

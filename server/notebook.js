'use strict';
// The notebook. Summer 1986, the Sandpiper Motor Lodge. A page opens each time the thing in the pool comes up past a mark on
// the wall, and a page once open stays open. The text of a page is only ever sent once it is open. All of it is fiction.
const PAGES = [
  { ft: 99, title: 'The quarter', text: `PROPERTY OF DOT. If you are Ray put it back.

June 20. The Sandpiper Motor Lodge has a pool but no water. Manny's mom says it leaks and she isn't paying to fill a leak. So it's just a big blue hole with leaves in it.

There's something in the deep end.

It was the size of a dog bed. Ray said it was a dog bed. Manny threw a quarter at it to prove it was a dog bed.

The quarter didn't bounce. Then it opened its eye.

The eye has George Washington in it.` },
  { ft: 9, title: 'What it likes', text: `June 24. We are doing this scientifically.

It does not like: popsicles, a sock, bread, the other sock.
It likes: coins.

Manny gave it a peso and got an eye with an eagle in it. Ray gave it an arcade token and that one came out kind of cross-eyed. Every eye has the thing you gave it inside, right in the middle, where a person has the black part.

I asked why it keeps the picture. Ray said it's a receipt.` },
  { ft: 8, title: 'It said hello', text: `July 2. It talks now. It only has words we gave it.

I read to it off the motel sign so it says VACANCY a lot. Manny taught it hello. Ray taught it something else and we had to spend a whole afternoon getting it to stop.

Today it put two words together by itself. Nobody taught it that. It said "more hello".

I wrote down the time, 4:40. I think that's the kind of thing you're supposed to write down.` },
  { ft: 7, title: 'Flashlights', text: `July 9. At night we go down with flashlights and it watches the lights. All the eyes, all at once. If you move slow they move slow.

If you hold your light on one that's sleeping it wakes up. It takes about three minutes. If all three of us do it, it's way faster. Ray timed it.

There was a fourth light tonight. By the ladder.

I counted us twice. Manny's mom was at work. It wasn't doing anything, just pointing down like ours.` },
  { ft: 6, title: 'The pool guy', text: `July 15. A man came about the leak. He measured the deep end and wrote down twelve feet. Then he measured it again and wrote down thirteen.

He asked Manny's mom who built the pool. She said it came with the motel. He asked who built the motel. She found the papers and they have a drawing of the whole place, every room, even the ice machine.

On the drawing the pool's already there. It isn't drawn like the other stuff. It just says EXISTING.

He didn't send a bill.` },
  { ft: 5, title: 'Tiles', text: `July 22. One of the tiles came off by the ladder. I put it in my pocket because it was pretty.

It's not flat on the back. It goes down to a point, sort of. It's about as long as my finger and the end is pink.

I showed Ray. He told me to put it back, and he wasn't being mean. He said it really quietly.

I went to put it back this morning. There was a new one coming in.` },
  { ft: 4, title: 'Why there is no water', text: `July 30. I asked it about the water. It had enough words by then.

It said "water is gone". I said I know, gone where. All the eyes looked at each other. I didn't know they could do that.

It said "I was thirsty".

I asked if it was still thirsty and it said no. I asked if it was hungry. It didn't say anything. It just looked at my pockets.` },
  { ft: 2, title: 'Which part', text: `August 8. We had it wrong. I drew it so I could think.

We thought the thing in the pool lived in the pool. Like a fish. But the pool was here first. The tiles grow back. The bottom keeps getting deeper. It's wet by the drain when it hasn't rained since May. And when it breathes, it isn't the thing that goes in and out. Go and look. Put your hand flat on the edge.

It's not in there because it fell in. That's where it's attached.

What do you have that's soft, and lives at the bottom, behind the teeth, and does all the talking?` },
  { ft: 0, title: 'The last page', text: `August 31. We go home tomorrow. I'm writing this on the edge with my feet hanging over, which I know.

It's nearly up to the top. It has so many eyes now and every one has something somebody gave it. I used to think it grew them so it could see us. It told me tonight that isn't what they're for. It learned the word last week and it was so proud.

They're the menu.

It isn't mean. It never took anything we didn't throw. It just wanted to find out what people can't help throwing in. It says it's nearly sure now. It says we should come back when we're bigger, and tell everybody, and bring what we have.

I said what if nobody comes.

It said "hello". It said "more hello".

There are a lot of flashlights tonight.` },
];
const open = (feet) => { let n = 0; for (let i = 0; i < PAGES.length; i++) if (feet <= PAGES[i].ft) n = i + 1; return n; };
const read = (n) => PAGES.map((p, i) => (i < n ? { i, title: p.title, text: p.text } : { i, title: null, at: p.ft }));
module.exports = { PAGES, open, read };

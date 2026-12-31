# Signed Statement

![A written warning that says Renee ignored her boss, beside Renee signing "I'm deaf. He called me, but I didn't hear him." We wrote the case, and an avatar plays Renee.](design/out/readme-hero.png)

**Answer a written warning at work in ASL.** Live: https://signed-statement.vercel.app (press "See the example live". An avatar signs for the worker and IRIS 5 reads it live, so you need no camera and no account)

Film, 2:50, captioned on screen: https://youtu.be/7ex3ZKmET8k

A write-up at work is on paper, in English, in the boss's words. A Deaf worker who signs has an answer to it, and the page has no place for that answer.

Signed Statement puts one there. Each accusation gets the worker's own signed answer beside it, with English the worker has checked, and the page asks for a meeting with a qualified interpreter.

## What happens

1. **Bring the paper.** Paste it or photograph it. Each accusation is listed in the paper's own words, with "No statement taken." beside it. If one was missed, press that line of the paper and answer it too.
2. **Be asked in ASL.** Sign-Speak's avatar signs the accusation and one neutral question: what happened? It never says "you" did something when the paper doesn't. If no safe wording is found, it signs the paper's own sentence.
3. **Answer in ASL.** The turn starts and ends with the hands. The English appears and the avatar signs it straight back.
4. **Check it.** Days, numbers and names are shown large, with the paper's own figure beside them. Tap a wrong word to fix it, sign the answer again, or leave it out. A yes counts only after that exact line has been signed back to the end, and only a yes puts it on the page.
5. **A second look.** A stronger model reads the recording in the background. If it tells other facts, the line comes off the page, and no yes counts, until the worker has picked one of the two and seen it signed. Fixing one word settles that word and nothing else.
6. **Ask a witness.** A coworker gets their own link. It shows what the paper says and nothing of the worker's answer. They sign, speak or type; the worker sees it in ASL and decides whether it goes on the page.
7. **Hand it over.** The page and the videos are locked in the browser and opened with a private link. The employer reads the English beside the signing, replies, and says whether an interpreter is booked. The worker has a second link of their own, where the reply is signed to them on any device.

What a worker needs to know before answering, choosing between two readings or sending the link is signed as well as written.

## Why

Teddy Beasley, a deaf warehouse worker who uses ASL, testified that he tried his voice, tried gesturing, and then asked for a meeting with an interpreter about his discipline. The court's opinion says none was provided ([Beasley v. O'Reilly Auto Parts](https://media.ca11.uscourts.gov/opinions/pub/files/202113083.pdf), 11th Circuit, 2023, pages 2, 13 and 14). The appeals court sent his claim back to the lower court. We could not confirm how it ended.

Since 8 November 2026, New York employees who cannot agree a correction with their employer can add a written statement to their personnel record ([Labor Law 210-b](https://legislation.nysenate.gov/pdf/bills/2025/S3460)).

## How it uses the Sign-Speak API

| What | Where |
|---|---|
| One WebRTC call both reads the worker (`slr`, IRIS 5 View) and carries the avatar that signs to them (`slg`) | [lib/live-call.ts](lib/live-call.ts), [lib/server/sign-speak.ts](lib/server/sign-speak.ts) |
| Sign Activity Detection starts a turn when the hands do, so nobody reaches for a button mid-answer | `turn()` in [lib/live-call.ts](lib/live-call.ts) |
| IRIS 5 Gaze reads the recording again through `/sign/translations`, and reads a witness who signs | [app/api/second-look/route.ts](app/api/second-look/route.ts), [app/api/signing/route.ts](app/api/signing/route.ts) |
| `/audio/transcriptions` writes down a witness who speaks | [app/api/speech/route.ts](app/api/speech/route.ts) |
| `/sign/generations` made the signed notes and the example's signer | [public/asl](public/asl), [public/sample](public/sample) |
| Transcripts are counted against turns, so a cancelled answer that arrives late never lands beside another accusation | [lib/in-order.ts](lib/in-order.ts) |

The browser gets a short-lived secret for the call, never our key.

### Five things we ran into

Each was measured on 30 or 31 December 2026, and may help the next person who builds on this API.

- **A signer far from the camera was read as nothing.** No text came back, and no warning. The browser now finds the signer's face and sends the part of the picture around them, held still while they sign ([lib/framing.ts](lib/framing.ts)). No picture leaves the browser for this.
- **The first signs were blurred.** Chrome starts a call at about 300 kbps. Asking for more in the VP8 settings brought it to about 1,500 from the first second (`startFast` in [lib/live-call.ts](lib/live-call.ts)).
- **The first signs were cut off.** Signing was reported 1.2 to 1.8 seconds after it began, so reading now starts 60 frames back.
- **Some turns never ended.** The end of signing was once reported 7 seconds late and once 67, which also blocked the next start. The browser now watches the picture for still hands too ([lib/motion.ts](lib/motion.ts)).
- **The avatar went quiet.** Within one call it signs the same sentence only once; the second time is dropped with no event. An invisible character in front makes it sign again ([lib/say-again.ts](lib/say-again.ts)).

After the last sign, the English came 5 to 12 seconds later in six hands-free answers. Two of those seconds are the app waiting to be sure the worker has finished.

## How often is a reading wrong?

We wrote the test, its limits and its pass marks [before running it](evidence/EVAL_PLAN.md). An avatar signed 60 answers that nothing had been tuned on, both models read the recordings, and another AI model marked every fact. In the app the first model reads live video instead. The test ran on commit `cb58f68`.

We have changed the comparison and the letter reader since. Today's code on the same saved readings and letters catches 28 of the 50, questions 1 of the 10 right ones, and finds all 46 accusations ([again.mjs](evidence/again.mjs)). We had seen the first results by then, so that is a check on our changes, not a new test. It says the same thing: a second model misses close to half.

| | Result | Pass mark |
|---|---|---|
| Readings with at least one wrong fact, first model alone | 50 of 60 (83%, 95% interval 72 to 91) | |
| Wrong readings the second model catches | 30 of 50 (60%, 46 to 72) | 80%, **missed** |
| Right readings it questions anyway | 3 of 10 (30%, 11 to 60) | 25%, **missed** |
| Accusations found in 20 warning letters | 45 of 46 (98%, 89 to 100) | 95%, met |

So a wrong line came with no warning at all in 20 of the 60 answers here, in 17 of the 60 public recordings below, and in 5 of the 40 framed ones. A second model is not enough, and the app does not rely on it. That is why every line is signed back and waits for the worker's own yes, and why days, numbers and names are shown large: they were wrong most. The marking is strict (a missing detail counts as wrong), the signer was an avatar, and an avatar's own mistakes are in these numbers.

### And when people sign?

An avatar can't show that, so we ran two more tests, each with its [plan](evidence/people/PLAN.md) [committed first](evidence/people/framed/PLAN.md). The clips are public recordings of ASL translators and native signers, from Meta's [2M-Flores-ASL](https://huggingface.co/datasets/facebook/2M-Flores-ASL) (CC BY-SA 4.0). They sign news, travel and science sentences, not answers to a warning. We contacted nobody.

| | 60 clips, whole picture, shrunk to 640 by 360 | 40 other clips, as the app sent them before | The same 40, framed around the signer |
|---|---|---|---|
| No text at all | 16 | 3 | 0 |
| A fact wrong or missing | 52 of 60 (87%, 76 to 93) | 22 of 40 (55%, 40 to 69) | 19 of 40 (48%, 33 to 62) |
| Facts kept | 50 of 155 | 68 of 102 | 81 of 102 |
| Wrong readings the app asks about (pass mark 80%) | 35 of 52, **missed** | | 14 of 19, **missed** |
| Right readings it asks about anyway (pass mark 25%) | 5 of 8, **missed** | | 4 of 21, met |

In the first set, every clip with no text showed a signer standing far back, and that is why the app now frames the signer. On the 40 new clips nobody was read as nothing any more and more facts were kept. By the rule we had set, the framing is still not proven: 7 clips turned right and 4 turned wrong, which can be chance (exact McNemar test, p = 0.55).

Every reading and every mark is in [evidence/](evidence/).

## What it does not do

- It does not replace an interpreter. The page says so and asks for one.
- It does not give legal advice, and it tells the worker to show the warning to a union steward or a lawyer first.
- It does not know who is signing, and a witness's name is whatever the worker typed.
- No Deaf person has tested it yet. The example case is ours and an avatar signs in it. We picked sentences for it that IRIS 5 reads well most of the time; the table above shows how often others go wrong.
- Anyone who has the private link can open it. The worker can delete the statement at any time.

## Run it

You need Node 26 and keys for Sign-Speak, Groq or Nebius, and a Vercel Blob store.

```sh
npm install
npm run dev        # http://localhost:4400
npm test           # 104 tests of the rules that protect the worker
npm run typecheck
npm run e2e        # walks the whole path in Chrome against the real API; uses credits
```

`.env.local` needs `SIGN_SPEAK_API_KEY`, `NEBIUS_API_KEY` (photos, and the fallback language model), `GROQ_API_KEY` and `BLOB_READ_WRITE_TOKEN`. With the dev server running, http://localhost:4400/states/list shows every screen without a live call.

Built from scratch for The IRIS 5 Hackathon by Sign-Speak, December 2026. MIT licence. The face finder is Google's MediaPipe with its BlazeFace model (Apache 2.0). The sentences and glosses in `evidence/people` come from 2M-Flores-ASL and stay under CC BY-SA 4.0.

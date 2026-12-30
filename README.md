# Signed Statement

**Answer a written warning at work in ASL.** Live: https://signed-statement.vercel.app/answer (open the example; it needs no camera and no account)

A write-up at work is on paper, in English, in the boss's words. A Deaf worker who signs has an answer to it, and the page has no place for that answer.

Signed Statement puts one there. Each accusation gets the worker's own signed answer beside it, with English the worker has checked, and the page asks for a meeting with a qualified interpreter.

## What happens

1. **Bring the paper.** Paste it or photograph it. Each accusation is listed in the paper's own words, with "No statement taken." beside it.
2. **Be asked in ASL.** Sign-Speak's avatar signs the accusation and one neutral question: what happened?
3. **Answer in ASL.** The English appears about two seconds after the last sign, and the avatar signs it straight back.
4. **Check it.** Days, numbers and names are shown large. Tap a wrong one to fix it, sign the answer again, or leave it out. Only a yes puts a line on the page.
5. **A second look.** A stronger model reads the recording in the background. If it tells other facts, the line comes off the page until the worker chooses.
6. **Hand it over.** The page and the videos are locked in the browser and opened with a private link. The employer reads the English beside the signing, replies, and says whether an interpreter is booked. The reply is signed back to the worker.

## Why

Teddy Beasley, a deaf warehouse worker who uses ASL, testified that he tried his voice, tried gesturing, and then asked for a meeting with an interpreter about his discipline. The court's opinion says none was provided ([Beasley v. O'Reilly Auto Parts](https://media.ca11.uscourts.gov/opinions/pub/files/202113083.pdf), 11th Circuit, 2023, pages 2, 13 and 14). The appeals court sent his claim back to the lower court. We could not confirm how it ended.

Since 8 November 2026, New York employees who cannot agree a correction with their employer can add a written statement to their personnel record ([Labor Law 210-b](https://legislation.nysenate.gov/pdf/bills/2025/S3460)).

## How it uses the Sign-Speak API

| What | Where |
|---|---|
| One WebRTC call both reads the worker (`slr`, IRIS 5 View) and carries the avatar that signs to them (`slg`) | [lib/live-call.ts](lib/live-call.ts), [lib/server/sign-speak.ts](lib/server/sign-speak.ts) |
| Sign Activity Detection starts and ends a turn when the hands do, so nobody reaches for a button mid-answer | `turn()` in [lib/live-call.ts](lib/live-call.ts) |
| IRIS 5 Gaze reads the recording again through `/sign/translations` | [app/api/second-look/route.ts](app/api/second-look/route.ts) |
| Transcripts are counted against turns, so a cancelled answer that arrives late never lands beside another accusation | [lib/in-order.ts](lib/in-order.ts) |

Two things we found and fixed on the way. Chrome starts a call at about 300 kbps, which blurred the first signs; asking for more in the VP8 settings brought it to about 1,500 kbps from the first second. And the browser sends the API a short-lived secret, never our key.

## How often is a reading wrong?

We wrote the test, its limits and its pass marks [before running it](evidence/EVAL_PLAN.md). An avatar signed 60 answers that nothing had been tuned on, both models read the recordings, and another AI model marked every fact. In the app the first model reads live video instead.

| | Result | Pass mark |
|---|---|---|
| Readings with at least one wrong fact, first model alone | 50 of 60 (83%, 95% interval 72 to 91) | |
| Wrong readings the second model catches | 30 of 50 (60%, 46 to 72) | 80%, **missed** |
| Right readings it questions anyway | 3 of 10 (30%, 11 to 60) | 25%, **missed** |
| Accusations found in 20 warning letters | 45 of 46 (98%, 89 to 100) | 95%, met |

So a second model is not enough, and the app does not rely on it. That is why every line is signed back and waits for the worker's own yes, and why days, numbers and names are shown large: they were wrong most. The marking is strict (a missing detail counts as wrong), the signer was an avatar, and an avatar's own mistakes are in these numbers. They say nothing about how well a Deaf person would be read. Every reading and every mark is in [evidence/](evidence/).

## What it does not do

- It does not replace an interpreter. The page says so and asks for one.
- It does not give legal advice, and it tells the worker to show the warning to a union steward or a lawyer first.
- No Deaf person has tested it yet. The example case is ours and an avatar signs in it.
- Anyone who has the private link can open it. The worker can delete the statement at any time.

## Run it

You need Node 26 and keys for Sign-Speak, Groq or Nebius, and a Vercel Blob store.

```sh
npm install
npm run dev        # http://localhost:4400
npm test           # the rules that protect the worker
npm run typecheck
npm run e2e        # walks the whole path in Chrome against the real API; uses credits
```

`.env.local` needs `SIGN_SPEAK_API_KEY`, `NEBIUS_API_KEY` (photos, and the fallback language model), `GROQ_API_KEY` and `BLOB_READ_WRITE_TOKEN`.

Built from scratch for The IRIS 5 Hackathon by Sign-Speak, December 2026. MIT licence.

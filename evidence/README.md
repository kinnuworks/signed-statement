# Test of the two readings

Signed Statement reads each signed answer with two IRIS 5 models and asks the worker to look again when the readings tell different facts. This folder tests how often that catches a wrong reading, and how often it asks when nothing was wrong. It also tests whether the app finds the accusations in a written warning.

`EVAL_PLAN.md` holds the question, the thresholds and the success rule. It was committed before any run.

## What is here

- `answers.json`: 60 short answers to a warning at work. Each lists the facts a reading has to keep, 200 in all.
- `warnings.json`: 20 warning letters with 46 accusations, copied word for word from each letter.
- `run.mjs`: an avatar signs each answer, IRIS 5 View and IRIS 5 Gaze read the clip, and the app's own code in `lib/` compares the two readings and lists the accusations.
- `score.mjs`: an AI model, different from the one in the app, marks each fact as kept, changed or missing. Changed and missing both count as wrong. The script then prints the three metrics and every miss.
- `again.mjs`: a later check, run on 31 December 2026 after we had seen the results. It puts the saved readings and letters through the code as it is now and writes `data/again.json`. It is not the test in the plan.
- `people/`: a second test on 60 public clips of people signing, with its own plan, run on 31 December 2026. `people/framed/`: a third, on 40 other clips, each read before and after the app frames the signer. Add `--people` or `--framed` to both commands below. The sentences and glosses are from Meta's 2M-Flores-ASL, CC BY-SA 4.0; we wrote the facts.
- `interval.py`: works out the 95% intervals.
- `data/`: the readings, claims and marks. Clips are left out of git because they are large; `run.mjs` makes them again.

We wrote all the answers and letters. The people and companies in them are invented.

SHA-256, from `shasum -a 256 evidence/answers.json evidence/warnings.json`:

    2ea62f95521d1c44c11f200a0cea5dcce88d153244b10b84e11e1ecacb6cc90c  answers.json
    973b009d8ea09ac12b39dec4d20e8b7b4b95a0cf566338003ad9025448700728  warnings.json

## Run it again

You need Node 26, Python 3, ffmpeg, and a `.env.local` in the project folder with `SIGN_SPEAK_API_KEY` and `NEBIUS_API_KEY`. The run uses paid API time.

    node evidence/run.mjs --dry
    node evidence/score.mjs --dry
    node evidence/run.mjs
    node evidence/score.mjs

The `--dry` commands use two sentences from the prototype that are not in the test. The full run starts only when the plan, the test set, `run.mjs` and `lib/` are committed, and it writes the commit into `data/run.json`. If it stops, the same command does what is missing. To repeat the whole test, move everything in `data/` except `.gitignore` to another folder first.

To correct a mark, open `data/verdicts.json`, set `hand` to `right` or `wrong`, give the reason in `note`, and score again. The score counts and lists every correction.

## How odd cases are counted

- If a reading or comparison is still missing after the retries, it counts against the app. A wrong answer is then not caught, and a right answer is a needless question.
- When a model finishes but sees no signing, the empty reading goes to the app like any other.
- An accusation is listed when one of the app's claims covers at least half of its text.
- The app also has the worker check people's names. Metrics 1 and 2 count only the comparison of the readings, as the plan says. The score shows the numbers with the name check on a separate line.

## What the first test doesn't show

- No person signs in it, Deaf or hearing. An avatar faces the camera and has no pauses or slips, so the results say nothing about how a real signer would be read.
- We did not check that the avatar signed each sentence correctly. A wrong reading may start with the avatar.
- Both models read a recorded clip. In the app, View reads live video, which can go worse on a slow line. The clips are also shrunk to 640 pixels wide at 30 frames a second before they are read.
- When both models make the same mistake, the app has nothing to compare. Those answers are printed under "Wrong and not caught".
- The app throws away any accusation that is not in the letter word for word, so "none invented" checks that this filter works. It does not measure the model behind it.
- With 60 answers the intervals are wide, and the letters are tidier than a photo of a creased page.

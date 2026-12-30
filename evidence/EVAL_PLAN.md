# Evaluation plan

This plan is written and committed before any evaluation run. The commit hash and time of this file show that the question, the data, the baseline and the success rule were fixed before any result existed. If something has to change after a run, the change goes under "Changes after the first run" with its reason, and the original lines stay as they were.

There are no real users in this evaluation. Nobody was recruited, messaged or contacted for it, and our own traffic counts as testing, never as usage.

Before this plan we tried the comparison on ten pairs of sentences while building the prototype. Those sentences are not in the test set.

## Question
When the app reads a signed answer wrong, does it notice before the English can go on the page?

## Metric and threshold
- Metric 1, caught: of the answers whose first reading gets at least one listed fact wrong, the share where the app asks the person to look again. Threshold: 80%.
- Metric 2, needless questions: of the answers whose first reading gets every listed fact right, the share where the app asks anyway. Threshold: at most 25%.
- Metric 3, claims: on 20 made-up warnings, the share of accusations the app lists, and the number of listed accusations whose words are not in the paper. Threshold: 95% listed, none invented.
- A fact that is missing from a reading counts as wrong, the same as a changed one. (Added 30 Dec, before any run.)
- The name check, which the app always asks for, is reported beside metric 1 and not counted in it. (Added 30 Dec, before any run.)
- "None invented" in metric 3 is guaranteed by the code, which drops any accusation whose words are not in the paper; we report how many the model tried. (Added 30 Dec, before any run.)
- Interval: 95%, from `python3 evidence/interval.py` (Wilson for k of n)

## Data
- Dataset: 60 short answers to a warning at work and 20 warnings, all written by us, in `evidence/answers.json` and `evidence/warnings.json`. Each answer lists its facts: who, when, how many or how long, where, and anything that did not happen.
- Signing: Sign-Speak's avatars sign the answers. No person signs in this test, so it says nothing about how a real signer would be read.
- Version or hash: SHA-256 of both files, committed before the first run.
- Split: none of these answers is used while building. Building uses the prototype's own sentences.

## Baseline
- Whose: Sign-Speak's IRIS 5 View alone (changed from Glance on 31 Dec, before any run), taken as it comes, which is what an app gets with one reading. It never asks, so it catches none; the number that matters beside it is how many of its 60 readings have a wrong fact.

## Success rule
Both thresholds in metrics 1 and 2 are met on the 60 answers, in one run, with no answer dropped. If a call to the API fails it is retried; an answer that still has no reading counts as not caught.

## Models and seeds
- Models: IRIS 5 View for the first reading (changed from Glance on 31 Dec, before any run, because the app now uses View), IRIS 5 Gaze for the second, and an AI model that compares them. A different AI model marks each listed fact right or wrong without knowing which reading it sees or what the app decided. We read every verdict of "wrong" by hand, and every correction we make to a verdict is listed.
- Seeds: none; temperature 0 where the model has one.

## How results are reported
Every result names its kind at first mention ("our own break test"), gives n, the period and a 95% interval, and links its rerun command and commit. Measured numbers and estimates are kept apart, and failures are shown next to successes.

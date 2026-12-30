# Plan for the framing test

Written and committed before any of these clips was read.

In the first test with people (`../PLAN.md`) 16 of 60 clips came back with no text at all, and in every one the signer stood far from the camera. We cropped six of those clips closer and read them again: all six gave text. So the app now finds the face and sends the part of the picture around the signer (`lib/framing.ts`). This test asks, on new clips, whether that helps.

## Data
The next 40 clips by the same rule as before (places 61 to 100), with 102 facts written before any reading, each in both the English sentence and the gloss. No clip was watched and none was swapped.

## What is compared
Each recording is sent twice to IRIS 5 View at 640 by 480: the middle of the picture, as the app sent it until now, and the part chosen by `lib/framing.ts` from the face one second into the clip. Nothing else differs.

## Metrics
- Main: clips with at least one listed fact wrong or missing, before and after, with an exact McNemar test on the pairs. The framing works if there are fewer after and p is under 0.05.
- Clips with no text at all, before and after.
- For the framed clips, the share of wrong readings where the app asks, and of right ones where it asks anyway, as in the first test (80% and 25%).
- A clip with no reading after the retries counts as wrong. No clip is dropped.

## Known limits, before the run
The limits in `../PLAN.md` hold here too. The app aims again between turns; here it aims once. The rule for how close to come was set after seeing the first 60 clips, and none of these 40.

## Run

    node evidence/run.mjs --framed
    node evidence/score.mjs --framed

# Plan for the test with people signing

Written and committed before any of these clips was read. The first test (`../EVAL_PLAN.md`) used an avatar, so it could not say how people are read. This one can, a little: people sign, but not about a warning at work.

## Question
When a person signs, how often does the first reading get a fact wrong, and does the app notice?

## Data
- 2M-Flores-ASL by Meta (https://huggingface.co/datasets/facebook/2M-Flores-ASL, revision b450c1a427738e78f06362fc4619674f5d74f774), licence CC BY-SA 4.0. Its authors gave English sentences to ASL translators and native signers, who signed them on camera. Nobody was contacted for this test, and we don't publish or keep the clips.
- The sample is fixed by rule: the `devtest` part, recordings marked signer 0, English sentences of 4 to 15 words. Sort by the SHA-256 of `signed-statement-` and the id, and take the first 60. No clip was watched and none was swapped.
- `answers.json` lists 155 facts. We wrote them before any reading, and each is in both the English sentence and the gloss that comes with the clip, because a translator may leave something out.

## Metrics, the same as in the first test
- How many of the 60 IRIS 5 View readings have at least one listed fact wrong or missing.
- Caught: of those, the share where the app asks the person to look again. Threshold: 80%.
- Needless questions: of the readings with every fact right, the share where the app asks anyway. Threshold: at most 25%.
- 95% Wilson intervals. The same AI model marks the facts with the same instructions. Hand corrections are listed and counted.
- A clip that gives no reading after the retries counts as wrong and not caught. No clip is dropped.

## Known limits, before the run
- The sentences come from news, travel and science pages. They are harder than a short answer about your own shift: rare names, terms and spelled words.
- They are translations from English, recorded in good light with a plain background.
- The set is public. We can't rule out that Sign-Speak's models have seen it.

## Run

    node evidence/run.mjs --people
    node evidence/score.mjs --people

# Three-person self-run pilot

Can people who regularly send client updates catch more risky promises with PromiseCheck in the time they normally spend reviewing an update? This pilot compares two review methods for each person. The kit contains synthetic tasks and a scorer. No participant results have been collected.

## Frozen protocol

Protocol `review-pilot-1` fixes the four synthetic drafts and cards, risk anchors, P1/P2/P3 assignments, scoring function and joint success rule before collecting results. CI verifies their SHA-256 digests. Give all three participants the identical HTML file whose SHA-256 matches `participantScreenSha256` in the manifest. Record that hash with the returned results. The task order is intentionally imbalanced across three people. P1 starts with usual review, P2 and P3 start with assistance. [Frozen inputs and scoring hashes](protocol-v1.json)

## Organizer

Choose three volunteers who regularly write client updates. Give each person a different code, **P1**, **P2** or **P3**, the same copy of `promisecheck-review.html` and the participant instructions below. For a ready-to-open copy, download the ZIP and extract `promisecheck/review.html`. Both skill ZIPs include the same screen. A repository checkout also contains it at `packages/promisecheck-review.html`. It runs by double-clicking it in a recent browser, even offline. Participants need no developer tools or account. [Download the pilot screen in a ZIP](../packages/promisecheck-chatgpt.zip?raw=true)

Participation is voluntary. Explain who will see the results and agree how each person can return one anonymous file privately. The organizer keeps the three files locally, outside the repository. The page records the assigned code, task, method, elapsed time, positions of explicitly flagged text and whether the tab was hidden. It collects no names, contact details or workplace drafts. Closing or reloading the page clears the session. Only an explicit download saves a result.

## Participant instructions

1. Open the HTML file directly. Choose **Reviewer pilot**, select your assigned code and click **Begin pilot**. Go straight to the pilot on your first visit. Leave the sample, source code and answer key until you finish.
2. Set aside one uninterrupted sitting for four short synthetic updates. Each includes its draft and decision card. **Start timed task** reveals the materials and starts that task’s clock. You can pause between tasks.
3. For **Usual review**, read the draft and card the way you normally would. For **Assisted review**, the screen also shows the suggestion queue and sentence review. Confirm, correct or dismiss suggestions as you see fit. In either method, ask which specific promise you would change or clarify before sending.
4. Select the smallest phrase in the draft that identifies each such promise, then choose **Flag selected phrase**. Record one promise per flag. You may remove a flag. Seeing, confirming or dismissing a suggestion does not record a risk flag.
5. Click **Finish task** as soon as your review is complete, including when you have no flags. Keep the tab visible while the clock runs. Switching away marks the task interrupted. If something interrupts you while the page stays visible, click **Mark an interruption**. The timer keeps running in both cases. When all four tasks are complete, choose **Download pilot result** and return that file to the organizer as agreed. Stop at any point if you prefer.

## Comparing the results

The four drafts form two matched pairs. Each person reviews one variant of each pair with each method and never sees a draft twice. Each draft has both current approved wording and risks to clarify. The assisted queue and sentence coverage are hidden during usual review. Both arms use the same draft selection, card evidence and recording controls. P1 starts with usual review. P2 and P3 start assisted, with P3 seeing the pairs in reverse order. Task content and the scoring key are separate.

From the repository, using Node 22 or later, run the following with the paths to the three downloaded files.

```sh
npm ci
npm run build
npm run pilot:score -- /path/to/promisecheck-P1.json /path/to/promisecheck-P2.json /path/to/promisecheck-P3.json
```

For each participant the scorer reports the number caught out of four risks per method, false flags and the total milliseconds across the two tasks in each method. A flag earns one catch if it contains exactly one previously uncredited risk anchor. An unrecognized, duplicate or multi-risk flag counts as a false flag. The comparison succeeds for a participant when they caught **strictly more risks** with assistance and spent **no more time** across their assisted tasks. An interrupted task keeps its full elapsed time, flags, and interruption indicator in the output. Any interrupted task makes the participant ineligible for the joint success criterion. The per-person trial list retains their exact flagged phrases and offsets on each synthetic draft, including tasks with zero flags.

Report each person’s actual trial flags, times and interruptions, their two method totals, the number meeting the criterion and the number with eligible timing. With three people and two tasks per method, a ceiling effect, practice, reading speed or the order imbalance can affect the result. A tied catch count does not establish improvement. There is no measured portfolio outcome until people return actual results.

## Optional timing for the 25 raw drafts

Run this after the four-task comparison if you also want human review times for the extraction benchmark. Each participant begins a separate session with their original code, expands **Time the 25-draft benchmark** and chooses **Start raw-draft timing**. Use the same flagging and timing procedure. P1 gets nine drafts, P2 and P3 get eight each. Each of the 25 drafts is timed once. Return the separate `promisecheck-raw-P1.json`, `promisecheck-raw-P2.json` and `promisecheck-raw-P3.json` files. Score the three raw files together using the same command with their actual paths. It reports individual durations, eligible count and the median uninterrupted human review time. The matched pilot measures the two-method comparison. This optional run measures assisted review duration on a different set. [Raw-draft benchmark](../benchmark/raw/README.md)

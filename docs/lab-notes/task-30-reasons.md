# Task 30: explain the price in euros (28 December 2026)

`python -m ml.reasons` prints the reasons for three very different tuning flats (a few seconds). It saves nothing. The app will call `explain_rate()`.

**In one sentence:** size decides most of the price, and location decides surprisingly little.

## How it works, to explain aloud

1. We start from a typical Tirana flat: 51.29 euros. That is the average of the 123 tuning flats on the log scale. The middle real price is 48.14 euros, a little lower.
2. For each input we ask how far it moves the prediction away from that average. SHAP answers this for the tree model, a multiplication for Ridge.
3. The correction for Tirana also uses the result of step 1, with a slope of 0.157. So each contribution of step 1 counts 1.157 times. Then the correction's own contributions are added.
4. The total difference in euros is shared in proportion. Distance, nearby places and rent level are one step, "location".
5. The eight largest steps are shown, the rest is "everything else".

## Checks

- 500 made-up flats, with a Ridge model, a Random Forest and gradient boosting as step 1: base plus steps equal the rate within one cent.
- 500 flats mixed from the inputs of the tuning half, with the real models: the largest gap is far below one cent. This was a single check, not a saved test.
- With Ridge in both parts, changing one input moves the prediction by exactly the contribution of that input.
- Contributions that cancel completely or almost: one unit on the log scale is worth (rate - base) / log(rate / base) euros. This always lies between base and rate, so nothing explodes.
- The test half was not opened.

## What failed

- **SHAP did not add up at first,** by up to 4%. Its "interventional" way rounds the splits of the trees to 32 bits, and many Tirana flats have a cleaning fee exactly on a split. The "tree_path_dependent" way is exact. For the shipped model both ways tell nearly the same story (correlation 0.98).
- **The pipeline changes the order of the inputs.** It puts the distances, the shortest stay and the cleaning fee first. Whoever reads coefficients must use `input_order()`.

## What we learned

Average size of a step over the 123 tuning flats, up or down, in euros: guests 4.99, bedrooms 4.51, cleaning fee 2.61, baths 2.58, dishwasher 2.28, free street parking 1.96, shortest stay 1.83, dryer 1.72, location 1.27.

- **Location is only the ninth largest.** It is among the eight shown steps for 48 of the 123 flats. The same typical flat costs between 36 and 45 euros at the centres of the 50 rent zones on the drawn map. Someone who knows Tirana will probably expect more.
- **Free street parking lowers the price** by about 2 euros, and a cleaning fee of 0 raises it. These are patterns the model learned in other cities. We did not look for the cause. They look odd as reasons.
- **An empty field is not neutral.** The pipeline fills it with the middle value of the other cities, which is 3 nights for the shortest stay against 1.5 in Tirana. Leaving out the shortest stay lowers the price by 3.6% in the middle flat. The step is then called "shortest stay (not given)".

## Good to know for later tasks

- **Task 31:** predict again with the amenity switched on. Do not read upgrades from the steps, because they compare with the average flat and not with the same flat without the amenity.
- **Tasks 40 and 41:** `explain_rate()` needs the tuning half, so its inputs must be saved with the model. It takes about 0.12 s per flat. The flat's cleaning fee must be in dollars, the steps come back in euros.
- **Task 39 or the screen in task 46:** decide whether to show the odd reasons as they are.

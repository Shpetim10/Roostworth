# The ten worst price errors

Task 64, retrospective analysis, 1 January 2027. The final test is complete; no model or data change follows from this analysis.

## Evidence and interpretation

F01-F10 are anonymous references to the **existing order** of `worst_flats` in [final_test.json](../models/final_test.json), model version `3ec44d7`, data date 30 November 2026. They are the ten largest absolute errors **as a percentage of the actual rate**, not the ten largest euro errors. The definition in [ml/tirana.py](../ml/tirana.py) is `100 × abs(predicted / actual - 1)`; [ml/evaluate.py](../ml/evaluate.py) ranks unrounded errors before exporting the records.

All prices below are EUR per booked night, without cleaning fees. “Actual” means the AirROI-derived target, not an independently confirmed booking price. Percentage errors are copied from the final export; euro gaps are calculated from its cent-rounded prices. Recalculating a percentage from those rounded prices can differ in the last decimal: F02 remains **99.3%**, as saved. Brackets show the saved model prediction range, not an interval for the error.

| Reference | Zone | Actual | Predicted likely [low, high] | Absolute euro error | Direction | Saved percentage error |
| --- | --- | ---: | ---: | ---: | --- | ---: |
| F01 | edge | €38.86 | €105.01 [€63.54, €159.58] | €66.15 | overestimated | 170.2% |
| F02 | centre | €46.50 | €92.65 [€59.09, €146.98] | €46.15 | overestimated | 99.3% |
| F03 | centre | €42.50 | €75.79 [€48.72, €115.49] | €33.29 | overestimated | 78.3% |
| F04 | edge | €23.51 | €39.58 [€28.45, €59.64] | €16.07 | overestimated | 68.4% |
| F05 | edge | €23.05 | €38.10 [€26.68, €57.77] | €15.05 | overestimated | 65.3% |
| F06 | centre | €184.88 | €68.37 [€44.79, €103.59] | €116.51 | underestimated | 63.0% |
| F07 | centre | €39.64 | €63.47 [€42.77, €91.03] | €23.83 | overestimated | 60.1% |
| F08 | centre | €30.09 | €48.13 [€35.62, €71.53] | €18.04 | overestimated | 60.0% |
| F09 | middle | €52.62 | €83.87 [€48.59, €119.34] | €31.25 | overestimated | 59.4% |
| F10 | centre | €46.55 | €73.30 [€49.24, €103.93] | €26.75 | overestimated | 57.5% |

For every entry, **observations** are exported facts or existing documented aggregates; **interpretations** are plausible hypotheses, not demonstrated causes or newly calculated feature contributions.

Location is known only to the exported distance zone. Under the existing [feature definitions](../ml/features.py), centre means under 1 km from Skanderbeg Square, middle means 1 to 1.5 km inclusive, and edge means over 1.5 km. Exact distances, neighbourhoods, coordinates and per-flat nearby-comparable counts are unavailable. The anonymous export intentionally omits identifiers and positions. The local `features.parquet`, `flats.parquet` and raw calendar are also absent, so a private source-row match or an independent calendar audit cannot be performed. No attempt was made to identify these properties through the quiz, map dots or external listings.

The [split note](lab-notes/task-14-split.md) records 123 tuning flats: 79 with one bedroom, 33 with two, and only five with three; 77 are central, 32 middle and 14 edge. These are **citywide/zone totals, not counts of nearby comparable flats**. The saved baseline is a useful local-data reference: it uses the same bedrooms and distance zone when at least five examples exist, otherwise a citywide fallback ([baseline methodology](lab-notes/task-15-baseline.md)). It is not a nearest-neighbour count. Exact feature-distribution or out-of-distribution checks cannot be made without the source rows.

## Individual findings

### F01: a cheap large flat at the sparsely represented edge

**Observed:** three bedrooms, eight guests, five beds, 2.5 baths and 20 listed amenities, including a fireplace, backyard and free on-site parking; minimum stay two nights, cleaning fee €19.07. Its €38.86 actual rate is far below both the €105.01 model estimate and €113.47 baseline, and below the model's lower bound. **Most plausible interpretation:** the model's expected price for a large, equipped flat does not represent this unusually cheap case well; only five three-bedroom tuning examples and 14 edge examples support that comparison. This is evidence of sparse support and an atypical price, not proof that its physical features are outside the training distribution. Why this particular flat is so cheap remains uncertain.

### F02: large capacity does not imply a high realised price

**Observed:** three bedrooms, nine guests, six beds, two baths and 19 listed amenities, including dishwasher, dryer, backyard and parking; minimum stay one night, zero cleaning fee. The central flat's €46.50 actual rate is below the €92.65 estimate and €113.47 baseline. Real nights booked are 19.18% versus 29.90% predicted. **Most plausible interpretation:** another failure of the sparse three-bedroom reference to represent a low-priced large flat; the rich recorded features do not explain its low price or bookings. Unrecorded condition or host pricing could matter, but neither is verified. Its cause is uncertain; low occupancy alone does not establish a data fault or deliberate discounting.

### F03: an equipped two-bedroom flat earns a low nightly rate

**Observed:** two bedrooms, five guests, three beds, two baths and 15 listed amenities, including dishwasher, workspace and balcony; minimum stay one night, cleaning fee €13.87. Actual €42.50 is below the €75.79 estimate and €65.86 baseline. Bookings are 67.12% of nights versus 41.03% predicted. **Most plausible interpretation:** the model fails to represent a relatively cheap, frequently booked flat despite its substantial recorded specification. The price/bookings pair is consistent with lower pricing attracting more bookings, but does not prove that strategy or causality. The precise reason for the premium prediction is unavailable; the export contains no per-feature explanation.

### F04: the edge reference misses a very cheap one-bedroom flat

**Observed:** one bedroom, four guests, three beds, one bath and 12 listed amenities, including balcony, parking and pets allowed; minimum stay one night, zero cleaning fee. Model €39.58 and baseline €37.97 both exceed actual €23.51 substantially. **Most plausible interpretation:** the local price level represented by both approaches is too high for this cheap edge case, rather than the model alone adding a large premium. Its distance is only known to exceed 1.5 km; 14 edge tuning flats cannot establish support for its particular street. A more local price difference is plausible, but the exact location, nearby comparisons and underlying cause are unknown.

### F05: a second cheap edge flat defeats almost the same reference

**Observed:** one bedroom, three guests, one bed, one bath and 11 listed amenities, including heating, oven, balcony and free on-site parking; minimum stay one night, cleaning fee €18.20. Actual €23.05 is below the €38.10 estimate and €37.97 baseline. **Most plausible interpretation:** the agreement between the two predictions, combined with F04's similar failure, supports a lower-price edge weakness rather than an error confined to a specific high-capacity profile. F04 and F05 are not known to be neighbours or in the same neighbourhood. Exact local support, individual discounts and source quality remain uncertain; the cleaning fee is separate from the target, not evidence of an incorrect currency conversion.

### F06: a very expensive one-bedroom flat is pulled toward ordinary prices

**Observed:** one bedroom, five guests, four beds, one bath and 19 listed amenities, including dishwasher, workspace and elevator; minimum stay one night, zero cleaning fee. Actual €184.88 exceeds model €68.37, its upper bound €103.59 and baseline €43.50. Real bookings are only 13.97% versus 31.92% predicted. **Most plausible interpretation:** the recorded rooms and amenities do not explain this exceptionally high booked-night rate, and the estimate remains too close to more ordinary flats. An unrecorded premium or the mix of dates actually booked could contribute, but neither is verified without property and calendar evidence. Calling it “luxury” or declaring its rate erroneous would be unsupported; the specific cause is uncertain.

### F07: ordinary two-bedroom pricing misses a cheaper, busier flat

**Observed:** two bedrooms, four guests, three beds, one bath and 13 listed amenities, including heating, elevator, balcony and pets allowed; minimum stay one night, zero cleaning fee. Actual €39.64 is below model €63.47 and baseline €65.86. Real bookings are 64.11% versus 32.03% predicted. **Most plausible interpretation:** like F03, a cheap, frequently booked flat is not represented by the usual price associated with its size. The model is slightly closer than the baseline, so this is not evidence that transferring amenity effects alone caused the failure. Discounting or unrecorded differences are hypotheses; neither price nor occupancy identifies the cause on its own.

### F08: low-price overestimation also affects a small central flat

**Observed:** one bedroom, two guests, one bed, one bath and 11 listed amenities, including heating, elevator, parking and crib; minimum stay one night, zero cleaning fee. Actual €30.09 is below model €48.13 and baseline €43.50. **Most plausible interpretation:** this is consistent with the already documented tendency to overestimate cheap flats, not just sparse large-flat or edge coverage. One-bedroom flats have 79 tuning examples citywide, so bedroom count alone does not establish an unusual property. Exact matching examples and the distribution of its amenity combination are unknown. The reason for its low individual rate remains uncertain.

### F09: a rich amenity profile overstates the central estimate, but the range covers it

**Observed:** two bedrooms, five guests, two beds, two baths and 23 listed amenities, the most among these ten, including dryer, dishwasher, workspace, BBQ and bathtub; minimum stay two nights, cleaning fee €25.13. Actual €52.62 is much nearer baseline €58.76 than model €83.87. **Most plausible interpretation:** the recorded feature combination may not command the premium learned from other flats; this is a hypothesis, not an attribution to any individual amenity. It is the **only one of the ten** whose actual price lies inside its saved range (€48.59-€119.34). The exact middle-zone location, nearby support and cause remain uncertain; a large point error does not itself mean its interval failed.

### F10: guest capacity and amenities do not capture a cheap, lightly booked flat

**Observed:** two bedrooms, six guests, three beds, one bath and 16 listed amenities, including dishwasher, workspace and free on-site parking; minimum stay one night, zero cleaning fee. Actual €46.55 is below model €73.30 and baseline €65.86. Real bookings are 15.34% versus 32.11% predicted. **Most plausible interpretation:** visible capacity and equipment do not capture the reasons this flat achieves a low rate and few bookings. Unlike F03 and F07, this is not a cheap, highly booked case, so one discount-and-volume explanation does not fit all failures. Unobserved constraints or measurement issues are possible, but neither is demonstrated; the cause remains uncertain.

## Recurring weaknesses and limits

- **Prices at the extremes are not represented well.** Nine cases overestimate actual rates of €23.05-€52.62; F06 underestimates €184.88. This is consistent with the pre-test [Task 23 observation](lab-notes/task-23-tirana.md) that cheap flats were predicted too high and dear ones too low. These ten were selected for extreme percentage errors, so their direction is not an estimate of bias across all flats. F06 has the largest euro error here but is only sixth by the frozen ranking.
- **The edge and large flats have limited support.** Three of these cases are edge flats, two have three bedrooms. Across the full final test, edge price error is 44.61% from 14 flats, versus 23.35% in the centre and 23.56% in the middle. Those aggregate figures do not establish which individual flat lacks nearby comparisons.
- **Ranges do not rescue most of these extremes.** Nine actual prices lie outside their saved ranges: eight below and F06 above; F09 is inside. Across all 134 test flats, price coverage is 74.63%, and edge coverage is 42.9%. This is separate from the tuning coverage of 82.11% in [validation.json](../models/validation.json).
- **Visible specifications leave individual differences unexplained.** Rich amenities occur in both cheap and expensive cases. The feature list omits direct measures of condition, finish and floor area; reviews and text are deliberately excluded. No observed association establishes what an upgrade, price change or omitted feature would cause. No new model explanations were calculated for this analysis.
- **There is no verified per-flat data-quality defect.** The saved targets and properties match the shared fields in [model_report.json](../models/model_report.json), but that is a consistency check between exports, not an independent source audit. The existing [Tasks 10/12 check](lab-notes/task-10-and-12-checks.md) audited 20 tuning flats, not these ten. Rounded anonymous records cannot establish duplicates, false amenities, unusual dates, currency mistakes or erroneous source prices. The raw rows and monthly calendars would be needed to investigate those possibilities.

The full-test price error is 25.62%, with a 95% interval of 23.94-29.51%. Its 1.72 percentage-point improvement over the baseline has an interval of -0.80 to 4.89: the final price result does **not** meet the positive-gain pass mark. This agrees with the [Task 63 result](lab-notes/task-63-final-test-result.md). AirROI estimates, surviving-host selection, one year of data and only 11 held-out H3 cells limit what can be concluded. These findings explain observed failures retrospectively; they do not justify tuning, deleting flats or changing the locked results.

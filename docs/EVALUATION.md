# Evaluation

Hunch has been tested with simulated data only. There is no study with real users yet, so this page makes no accuracy claim.

| Question | How it is checked |
| :--- | :--- |
| Does the focus forecast move towards a person's real pattern? | `engine/tests/test_activity_learning.py` trains on a simulated person who focuses for about an hour. The forecast starts at 30 minutes and moves to about 60. |
| Do the cost formulas pick the expected action? | Unit tests in `phone/app/src/test` cover each action and the boundaries between them. |
| Can private content leak into stored events? | `tools/test` checks every event schema against the list of forbidden fields. |
| Do both sides of the sync protocol agree? | The phone tests pair with a mock laptop through a mock relay, including tampered messages. |

## What a real evaluation needs

1. A few people using Hunch for at least two weeks.
2. Forecasts compared with a simple baseline, such as each person's median streak.
3. A log of held alerts that people say they needed sooner.

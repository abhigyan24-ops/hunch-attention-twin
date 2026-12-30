# Hunch brand

Hunch is a developer tool. It should look like one: a small piece of hardware and a terminal, not a toy.

## Mark
- `hunch-mark.svg`: a chip outline with three pins a side and an H of large lamps, in signal colours: blue `#4D9FFF`, green `#3FE08F`, amber `#FFC247`, red `#FF5D73` and white. These colours belong to the icon only; the widget and the apps keep the mint accent. At 32 px and below, the tray and browser icons use a solid H without pins.
- `hunch-mark-mono.svg`: the chip in one colour, for places that tint icons.

## Widget and display
The floating widget is a 72 px chip: minutes and seconds on the die, a progress track around it and an amber count of held alerts. Inside the apps, a 31 by 11 dot matrix shows the same states.

## Colour
| Use | Dark | Light |
| --- | --- | --- |
| Background | `#0B0D10` | `#F1F3F5` |
| Panel | `#13161B` | `#FFFFFF` |
| Line | `#282E37` | `#D8DDE3` |
| Text | `#E8EDF2` | `#10151B` |
| Accent (mint) | `#93FBE6` | `#0A6355` |
| Held or warning | `#FFAB57` | `#6B3A0B` |

Dark is the default. The chip and display are dark in both themes. A faint circuit pattern (`docs/assets/circuit.svg`) may sit behind page backgrounds.

## Type and shape
Doto (the dot face) for the wordmark, clocks and large numbers or headlines only. Geist Mono for everything else. Corners are 4 to 12 px. Panels are flat with a hairline border and a title strip. No mascots or pill buttons.

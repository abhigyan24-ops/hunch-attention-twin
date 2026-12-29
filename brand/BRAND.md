# Hunch brand

Hunch is a developer tool. It should look like one: a small piece of hardware and a terminal, not a toy.

## Mark
- `hunch-mark.svg`: an H in lit lamps on a dark panel, with one amber lamp for a held alert.
- `hunch-mark-mono.svg`: the same lamps in one colour, for places that tint icons.

## Display
A 31 by 11 dot matrix. It shows the time left in a session, a signal trace when idle, a warning when you drift and a tick when you finish. Unlit lamps stay faintly visible. The Windows app, the phone app and the website draw the same patterns.

## Colour
| Use | Dark | Light |
| --- | --- | --- |
| Background | `#0B0D10` | `#F1F3F5` |
| Panel | `#13161B` | `#FFFFFF` |
| Line | `#282E37` | `#D8DDE3` |
| Text | `#E8EDF2` | `#10151B` |
| Accent | `#93FBE6` | `#086F5A` |
| Held or warning | `#FFAB57` | `#6B3A0B` |

Dark is the default. The display is dark in both themes.

## Type and shape
One monospace face (Cascadia Mono on Windows, JetBrains Mono on the web, the system monospace on Android). Corners are 4 to 8 px. Panels are flat with a hairline border and a title strip. No mascots, gradients for decoration or pill buttons.

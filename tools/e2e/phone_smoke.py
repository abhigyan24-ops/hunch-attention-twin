"""Drives the debug app on a running emulator the way a person would.

Prints what is on screen after each step, saves screenshots, and fails if the app
crashes, a step cannot be found, or an alert posted during a session is not held.
"""

import base64
import pathlib
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

from PIL import Image

PKG = "com.dhyan.app"
OUT = pathlib.Path("e2e-phone")
problems = []


def adb(*args, check=False, binary=False):
    result = subprocess.run(["adb", *args], capture_output=True, check=check, timeout=120)
    return result.stdout if binary else result.stdout.decode("utf-8", "replace")


def screen():
    """Returns [(label, centre)] for everything with text or a description."""
    for _ in range(5):
        adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
        xml = adb("shell", "cat", "/sdcard/ui.xml")
        if xml.startswith("<?xml"):
            break
        time.sleep(2)
    else:
        return []
    found = []
    for node in ET.fromstring(xml).iter("node"):
        label = node.get("text") or node.get("content-desc")
        if label:
            x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
            found.append((label.replace("\n", " "), ((x1 + x2) // 2, (y1 + y2) // 2)))
    return found


def show(name):
    labels = [label for label, _ in screen()]
    print(f"\n=== {name} ===\n" + " | ".join(labels), flush=True)
    (OUT / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p", binary=True))
    return labels


def swipe(up=True):
    a, b = ("1700", "700") if up else ("700", "1700")
    adb("shell", "input", "swipe", "500", a, "500", b, "300")
    time.sleep(1)


def tap(pattern, scrolls=4, required=True):
    """Taps the first label matching the pattern, scrolling down to find it."""
    for attempt in range(scrolls + 1):
        for label, (x, y) in screen():
            if re.fullmatch(pattern, label, re.IGNORECASE):
                adb("shell", "input", "tap", str(x), str(y))
                time.sleep(2)
                return True
        if attempt < scrolls:
            swipe()
    if required:
        problems.append(f"nothing on screen matched '{pattern}'")
    return False


def top():
    for _ in range(4):
        swipe(up=False)


OUT.mkdir(exist_ok=True)
adb("install", "-r", "-g", "phone/app/build/outputs/apk/debug/app-debug.apk", check=True)
adb("logcat", "-c")
adb("shell", "cmd", "notification", "allow_listener", f"{PKG}/{PKG}.collectors.NotifCollector")
adb("shell", "appops", "set", PKG, "GET_USAGE_STATS", "allow")
adb("shell", "am", "start", "-W", "-n", f"{PKG}/.MainActivity")
time.sleep(8)
show("01-first-launch")
# A fresh install opens on the welcome screen.
if tap(r"Start using Hunch", scrolls=1, required=False):
    show("01b-after-welcome")

if tap(r"Start \d+ minutes"):
    show("02-session-running")
    adb("shell", "cmd", "notification", "post", "-t", "'Flash sale'", "promo", "'50 percent off today'")
    time.sleep(8)
    top()
    labels = show("03-after-alert")
    if not any(re.search(r"Show now|Bring all back", label) for label in labels):
        swipe()
        labels = show("04-after-alert-scrolled")
        if not any(re.search(r"Show now|Bring all back", label) for label in labels):
            problems.append("an alert posted during a focus session was not listed as held")
    top()
    if tap(r"End session"):
        show("05-end-dialog")
        tap(r"End session", scrolls=0, required=False)
        labels = show("06-after-session")
        if any(re.search(r"alerts? waiting$", label) and not label.startswith("No ") for label in labels):
            problems.append("alerts were still waiting after the session ended")

top()
for name, pattern in (("07-insights", r"Insights.*"), ("08-what-if", r"What-if")):
    if tap(pattern, scrolls=0):
        show(name)
        swipe()
        show(name + "-scrolled")
        top()
if tap(r"Settings", scrolls=0):
    show("09-settings")
    for i in range(3):
        swipe()
        show(f"10-settings-{i}")

crashes = adb("logcat", "-d", "-b", "crash")
if PKG in crashes:
    problems.append("the app crashed")
    print(crashes[-6000:])

# Small copies of the screenshots go into the log, so they can be read without downloading anything.
for png in sorted(OUT.glob("*.png")):
    jpg = png.with_suffix(".jpg")
    image = Image.open(png).convert("RGB")
    image.thumbnail((270, 2000))
    image.save(jpg, quality=60)
    print(f"SHOT {png.stem} {base64.b64encode(jpg.read_bytes()).decode()}")

for problem in problems:
    print(f"::error::{problem}")
sys.exit(1 if problems else 0)

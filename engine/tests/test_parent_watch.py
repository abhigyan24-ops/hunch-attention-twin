import subprocess
import sys
import threading

from twin.parent_watch import watch_parent


def test_notices_when_the_parent_is_gone():
    parent = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
    gone = threading.Event()
    watch_parent(str(parent.pid), gone.set, interval=0.05)
    assert not gone.wait(0.3)
    parent.kill()
    parent.wait()
    assert gone.wait(5)


def test_ignores_a_missing_or_bad_number():
    assert watch_parent(None) is None
    assert watch_parent("") is None
    assert watch_parent("-1") is None

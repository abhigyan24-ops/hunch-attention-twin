"""Stops the engine when the desktop app that started it is gone.

A normal quit stops the engine. A crash or a forced close does not, and the orphan would hold
the port so the next start could not use it.
"""

import os
import threading
import time


def _wait_until_gone(pid: int, interval: float = 2.0) -> None:
    if os.name == "nt":
        import ctypes

        kernel = ctypes.windll.kernel32
        kernel.OpenProcess.restype = ctypes.c_void_p
        handle = kernel.OpenProcess(0x00100000, False, pid)  # SYNCHRONIZE
        if handle:
            kernel.WaitForSingleObject(ctypes.c_void_p(handle), 0xFFFFFFFF)
            kernel.CloseHandle(ctypes.c_void_p(handle))
            return
        if ctypes.GetLastError() != 87:  # anything but "no such process": leave the engine running
            threading.Event().wait()
        return
    while True:
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            return
        except PermissionError:
            pass
        time.sleep(interval)


def watch_parent(value, on_gone=lambda: os._exit(0), interval: float = 2.0):
    """Starts watching the process named by value. Does nothing when there is no usable number."""
    if not value or not value.isdigit() or int(value) <= 0:
        return None

    def run():
        _wait_until_gone(int(value), interval)
        on_gone()

    thread = threading.Thread(target=run, name="parent-watch", daemon=True)
    thread.start()
    return thread

"""Bound XCTest launch/runtime; output stays in caller's private file."""
import os
import signal
import subprocess
import sys

def run(seconds, command):
    child = subprocess.Popen(command, start_new_session=True)
    try:
        return child.wait(timeout=seconds)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(child.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        try:
            child.wait(timeout=10)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.wait()
        print("Native command reached its private test time limit.", file=sys.stderr)
        return 124

if __name__ == "__main__":
    sys.exit(run(int(sys.argv[1]), sys.argv[2:]))

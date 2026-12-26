#!/bin/bash
# Wait (up to $1 seconds) for the laptop to be at least 65% idle, then run the rest of the command line and report how idle it was.
limit=$1; shift; for ((i = 0; i < limit; i += 2)); do idle=$(top -b -d 1 -n 2 | awk '/%Cpu/{v=$8} END{print int(v)}'); [ "$idle" -ge 65 ] && break; done; echo "idle before: $idle%"; "$@"

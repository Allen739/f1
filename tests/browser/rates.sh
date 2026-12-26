#!/bin/bash
# Real frame rates, one run at a time, each started only when the laptop is quiet. rates.sh seconds-to-wait [seconds per run]
cd "$(dirname "$0")/../.."; limit=${1:-600}; secs=${2:-14}; idle() { top -b -d 2 -n 2 | awk '/%Cpu/{v=$8} END{print int(v)}'; }
start=$(date +%s); quiet=0; for job in "gl 1920x1080 fixed=1" "gpu 1920x1080 fixed=1" "gl 1366x768 fixed=1" "gl 1920x1080 "; do set -- $job
  while :; do i=$(idle); if [ "$i" -ge 60 ]; then quiet=$((quiet + 1)); else quiet=0; fi; [ $quiet -ge 2 ] && break; [ $(($(date +%s) - start)) -gt "$limit" ] && break; done
  echo "== $1 $2 ${3:-adaptive}: idle before $i%"; SIZE=$2 timeout 50 node tests/browser/live.mjs $1 $secs "$3&skip=4" | grep -oE '"(fps|median|p95|p99|worst|late|scale|at)":[0-9.]+' | tr '\n' ' '; echo; echo "   idle after $(idle)%"; done

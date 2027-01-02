#!/usr/bin/env bash
# Viewing tool only (not a check): needs ffmpeg, which is on the art machine.
# scripts/art/contact-sheet.sh <out.png> <rowDir:dir>... : rows of idle..death at 3x on a grey floor
set -e; OUT=$1; shift; T=$(mktemp -d); r=0
for spec in "$@"; do D=${spec%%:*}; S=${spec##*:}; args=(); i=0
  for p in idle walk1 walk2 dash hit death; do args+=(-i "$D/$S-$p.png"); done
  ffmpeg -v error -y "${args[@]}" -filter_complex "color=c=0x5a5f55:s=384x64[bg];[0:v][1:v][2:v][3:v][4:v][5:v]hstack=6[s];[bg][s]overlay,scale=1152:192:flags=neighbor,pad=1152:198:0:0:color=0x2b3a2b" -frames:v 1 "$T/r$r.png"; r=$((r+1)); done
ins=(); for ((k=0;k<r;k++)); do ins+=(-i "$T/r$k.png"); done
ffmpeg -v error -y "${ins[@]}" -filter_complex "vstack=$r" -frames:v 1 "$OUT"

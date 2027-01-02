#!/usr/bin/env bash
# Viewing tool only (not a check): needs ffmpeg, which is on the art machine.
# usage: scripts/art/walk-strip.sh <frameDir> <direction> <out.gif>  -> walk1, idle, walk2, idle at 4x on a mid-grey floor, 4 fps
set -e
D=$1; S=$2; OUT=$3; T=$(mktemp -d)
i=0; for p in walk1 idle walk2 idle; do cp "$D/$S-$p.png" "$T/f$i.png"; i=$((i+1)); done
ffmpeg -v error -y -framerate 4 -i "$T/f%d.png" -filter_complex "color=c=0x5a5f55:s=64x64[bg];[bg][0:v]overlay=shortest=1,scale=256:256:flags=neighbor,split[a][b];[a]palettegen=reserve_transparent=0[p];[b][p]paletteuse" -loop 0 "$OUT"
# also a static 4-frame strip for quick viewing
ffmpeg -v error -y -i "$T/f0.png" -i "$T/f1.png" -i "$T/f2.png" -i "$T/f3.png" -filter_complex "color=c=0x5a5f55:s=256x64[bg];[0:v][1:v][2:v][3:v]hstack=4[s];[bg][s]overlay,scale=1024:256:flags=neighbor" -frames:v 1 "${OUT%.gif}-strip.png"
rm -r "$T"

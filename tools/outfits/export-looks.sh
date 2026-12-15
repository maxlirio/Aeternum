#!/bin/sh
# Every look in looks.txt, exported from the ADVENTURER wardrobe (read only: its own export tool, which writes under its ignored out/) and
# packed for a game: → ~/Developer/ADVENTURER/out/game/aeternum/looks/<id>.glb. A look already there is left alone (delete it to redo it).
#   sh tools/outfits/export-looks.sh [id ...]
HERE="$(cd "$(dirname "$0")" && pwd)"; ADV="$HOME/Developer/ADVENTURER"; OUT="$ADV/out/game/aeternum/looks"; mkdir -p "$OUT"
grep -v '^#' "$HERE/looks.txt" | while IFS='|' read -r id wear; do
  [ -n "$id" ] || continue
  if [ $# -gt 0 ]; then case " $* " in *" $id "*) ;; *) continue ;; esac; fi
  [ -f "$OUT/$id.glb" ] && { echo "$id: there"; continue; }
  echo "== $id: $wear ($(date +%H:%M:%S))"
  ( cd "$ADV" && EXTRA='&gamehair' sh tools/gamepack/export_pack.sh "$wear" "$OUT/$id.tmp.glb" ) 2>&1 | tail -4
  [ -f "$OUT/$id.tmp.glb" ] && mv "$OUT/$id.tmp.glb" "$OUT/$id.glb" || echo "$id: FAILED"
done
echo "all done $(date +%H:%M:%S)"

#!/usr/bin/env bash
# Dev-only: the Studio's skies (Poly Haven, CC0) into public/models/skies: <name>.hdr lights the scene (1k),
# <name>.jpg is the sky you see behind it (4096x2048, from Poly Haven's own tonemapped picture).
set -euo pipefail
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.2/blender.exe}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../public/models/skies"
TMP="${TMPDIR:-/tmp}/marketo-skies"
mkdir -p "$OUT" "$TMP"
# our name = Poly Haven id
SKIES="day=kloofendal_48d_partly_cloudy_puresky sunset=qwantani_sunset_puresky night=qwantani_night_puresky overcast=kloofendal_overcast_puresky dawn=qwantani_dawn_puresky"
for pair in $SKIES; do
  name="${pair%%=*}"; id="${pair#*=}"
  curl -sfL -A "marketo-dev" -o "$OUT/$name.hdr" "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/${id}_1k.hdr"
  curl -sfL -A "marketo-dev" -o "$TMP/$name.jpg" "https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/${id}.jpg"
  "$BLENDER" -b --factory-startup --python-expr "import bpy; i=bpy.data.images.load(r'$(cygpath -w "$TMP/$name.jpg")'); i.scale(4096,2048); s=bpy.context.scene; s.render.image_settings.file_format='JPEG'; s.render.image_settings.quality=86; i.save_render(r'$(cygpath -w "$OUT/$name.jpg")', scene=s)" >/dev/null 2>&1
  echo "$name: $(du -h "$OUT/$name.hdr" | cut -f1) hdr, $(du -h "$OUT/$name.jpg" | cut -f1) jpg"
done

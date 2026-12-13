#!/usr/bin/env bash
# Dev-only: packs the people part of the Studio's model library into public/models/people.
# SRC = the folder the CC0 packs were unzipped into (Quaternius: Universal Base Characters, Universal Animation
# Library 1 + 2, Modular Character Outfits - Fantasy, all Standard / free versions).
set -euo pipefail
SRC="${1:?source folder}"
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.2/blender.exe}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../public/models/people"
mkdir -p "$OUT"
pack() { "$BLENDER" -b --factory-startup -P "$HERE/pack.py" -- "$@" 2>&1 | grep -E "PACKED|MISSING|Error|rror:" || true; }

UBC="$SRC/ubc/x/Universal Base Characters[Standard]"
pack "$UBC/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf" "$OUT/body_m.glb" --no-anims
pack "$UBC/Base Characters/Godot - UE/Superhero_Female_FullBody.gltf" "$OUT/body_f.glb" --no-anims
for h in Hair_Beard Hair_Buns Hair_Buzzed Hair_BuzzedFemale Hair_Long Hair_SimpleParted Eyebrows_Female Eyebrows_Regular; do
  lc="$(echo "$h" | tr 'A-Z' 'a-z')"
  pack "$UBC/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/$h.gltf" "$OUT/$lc.glb" --no-anims --max 512
done

OF="$SRC/modular-character-outfits-fantasy/x/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits"
for o in Male_Peasant Female_Peasant Male_Ranger Female_Ranger; do
  lc="$(echo "$o" | tr 'A-Z' 'a-z')"
  pack "$OF/$o.gltf" "$OUT/outfit_$lc.glb" --no-anims
done

pack "$SRC/ual1/Animation Library[Standard]/Unreal Engine/AL_Standard.fbx" "$OUT/anims_1.glb" --anims-only
pack "$SRC/ual2/Universal Animation Library 2 [Standard]/Unreal-Godot/UAL2_Standard.glb" "$OUT/anims_2.glb" --anims-only
ls -la "$OUT"

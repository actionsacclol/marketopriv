# Dev-only: turns a source model file (glTF, GLB or FBX from a CC0 pack) into a small web-ready .glb for the
# Studio's model library (public/models). Blender is a build tool here only: the app never needs it.
#
#   blender -b --factory-startup -P scripts/models/pack.py -- <src> <out.glb> [--max 1024] [--anims-only] [--no-anims]
#     [--keep NAME,NAME] [--drop NAME,NAME] [--pieces]
#
# --anims-only  keep only the armature and its actions (an animation library, no mesh)
# --no-anims    drop every action (a body, hair or outfit)
# --keep / --drop  object names to keep / drop (prefix match)
# --pieces      a kit: every top-level object is exported as its own named node at the origin, so the app can
#               place any piece by name (the kit's own layout is thrown away)
# Textures are shrunk to --max px and written as WebP.

import bpy, sys, os

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
opts = argv[2:]


def opt(name, default=None):
    if name in opts:
        i = opts.index(name)
        if i + 1 < len(opts) and not opts[i + 1].startswith("--"):
            return opts[i + 1]
        return True
    return default


MAX = int(opt("--max", "1024"))
ANIMS_ONLY = bool(opt("--anims-only", False))
NO_ANIMS = bool(opt("--no-anims", False))
KEEP = [k for k in str(opt("--keep", "")).split(",") if k] if opt("--keep") else []
DROP = [k for k in str(opt("--drop", "")).split(",") if k] if opt("--drop") else []
PIECES = bool(opt("--pieces", False))

bpy.ops.wm.read_factory_settings(use_empty=True)
ext = os.path.splitext(src)[1].lower()
if ext == ".fbx":
    bpy.ops.import_scene.fbx(filepath=src)
elif ext == ".obj":
    bpy.ops.wm.obj_import(filepath=src)
else:
    bpy.ops.import_scene.gltf(filepath=src)

for a in bpy.data.actions:
    a.name = a.name.split("|")[-1]

for o in list(bpy.data.objects):
    drop = False
    if ANIMS_ONLY and o.type != "ARMATURE":
        drop = True
    if KEEP and o.type != "ARMATURE" and not any(o.name.startswith(k) for k in KEEP):
        drop = True
    if any(o.name.startswith(k) for k in DROP):
        drop = True
    if drop:
        bpy.data.objects.remove(o, do_unlink=True)

if NO_ANIMS:
    for o in bpy.data.objects:
        if o.animation_data:
            o.animation_data_clear()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

if PIECES:
    # Every top-level object to the origin, so a piece's position is where the app puts it.
    for o in bpy.data.objects:
        if o.parent is None:
            o.location = (0, 0, 0)

# Some packs point at "<name>_png.png" files they do not ship: use "<name>.png", or drop the map if that is
# missing too (an empty texture entry breaks loaders).
for img in list(bpy.data.images):
    p = bpy.path.abspath(img.filepath)
    if img.source != "FILE" or img.packed_file or os.path.exists(p):
        continue
    alt = p.replace("_png.png", ".png")
    if alt != p and os.path.exists(alt):
        img.filepath = alt
        img.reload()
    else:
        print("MISSING", p)
        for mat in bpy.data.materials:
            if mat.node_tree:
                for n in list(mat.node_tree.nodes):
                    if n.type == "TEX_IMAGE" and n.image == img:
                        mat.node_tree.nodes.remove(n)
        bpy.data.images.remove(img)

for img in bpy.data.images:
    if img.size[0] > MAX or img.size[1] > MAX:
        k = MAX / max(img.size[0], img.size[1])
        img.scale(max(1, int(img.size[0] * k)), max(1, int(img.size[1] * k)))

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_image_format="WEBP",
    export_image_quality=82,
    export_animation_mode="ACTIONS",
    export_animations=not NO_ANIMS,
    export_force_sampling=True,
    export_optimize_animation_size=True,
    export_def_bones=False,
    export_morph=True,
    export_apply=False,
)
print("PACKED", out, os.path.getsize(out))

# Dev-only: packs a folder of glTF pieces (one CC0 kit) into ONE .glb where every piece is a top-level node named
# after its file, sitting at the origin, sharing textures. The app places pieces by name.
#
#   blender -b --factory-startup -P scripts/models/kit.py -- <folder of .gltf> <out.glb> [--max 1024] [--only A,B,C] [--prefix X_]
#   --only: piece names to keep (file stems; a trailing * matches a prefix)

import bpy, sys, os, glob

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
opts = argv[2:]


def opt(name, default=None):
    if name in opts:
        i = opts.index(name)
        return opts[i + 1] if i + 1 < len(opts) else True
    return default


MAX = int(opt("--max", "1024"))
ONLY = [x for x in str(opt("--only", "")).split(",") if x]


def wanted(stem):
    if not ONLY:
        return True
    return any(stem == o or (o.endswith("*") and stem.startswith(o[:-1])) for o in ONLY)


bpy.ops.wm.read_factory_settings(use_empty=True)
files = sorted(glob.glob(os.path.join(src, "*.gltf")) + glob.glob(os.path.join(src, "*.glb")))
pieces = 0
for f in files:
    stem = os.path.splitext(os.path.basename(f))[0]
    if not wanted(stem):
        continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in new if o.parent is None or o.parent not in new]
    if not roots:
        continue
    # One root per piece: an empty named after the file, holding what the file had (its own objects are renamed
    # first, so the empty gets the clean name).
    for r in roots:
        r.name = stem + "_mesh"
    holder = bpy.data.objects.new(stem, None)
    bpy.context.scene.collection.objects.link(holder)
    for r in roots:
        r.parent = holder
    holder.location = (0, 0, 0)
    pieces += 1

# Textures loaded once per file by the importer: keep one image per file path and point every user at it.
by_path = {}
for img in list(bpy.data.images):
    key = bpy.path.abspath(img.filepath) or img.name
    key = key.replace("_png.png", ".png")
    if key in by_path and by_path[key] is not img:
        img.user_remap(by_path[key])
        bpy.data.images.remove(img)
    else:
        by_path[key] = img

# The same for materials with the same name (the importer adds .001, .002...).
by_name = {}
for m in list(bpy.data.materials):
    base = m.name.split(".")[0]
    if base in by_name and by_name[base] is not m:
        m.user_remap(by_name[base])
        bpy.data.materials.remove(m)
    else:
        by_name[base] = m

# Missing pictures: some packs keep them in a Textures folder up the tree, not beside the models.
tex_dirs = []
d = os.path.abspath(src)
for _ in range(4):
    for name in ("Textures", "textures"):
        if os.path.isdir(os.path.join(d, name)):
            tex_dirs.append(os.path.join(d, name))
    d = os.path.dirname(d)
for img in list(bpy.data.images):
    p = bpy.path.abspath(img.filepath)
    if img.source != "FILE" or img.packed_file or not p or os.path.exists(p):
        continue
    base = os.path.basename(p)
    for cand in [p.replace("_png.png", ".png")] + [os.path.join(t, b) for t in tex_dirs for b in (base, base.replace("_png.png", ".png"))]:
        if os.path.exists(cand):
            img.filepath = cand
            img.reload()
            break
    else:
        print("MISSING", p)

for img in bpy.data.images:
    if img.size[0] > MAX or img.size[1] > MAX:
        k = MAX / max(img.size[0], img.size[1])
        img.scale(max(1, int(img.size[0] * k)), max(1, int(img.size[1] * k)))

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    export_image_format="WEBP",
    export_image_quality=82,
    export_animations=False,
    export_apply=True,
)
print("KIT", out, pieces, "pieces", os.path.getsize(out), "bytes", len(bpy.data.images), "images")

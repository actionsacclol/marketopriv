# Dev-only: prints every piece of a packed kit with its bounding box in glTF axes (x, y up, z): name minx maxx miny maxy minz maxz
import bpy, sys
from mathutils import Vector
argv = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=argv[0])
bpy.context.view_layer.update()
for o in sorted([o for o in bpy.data.objects if o.parent is None], key=lambda o: o.name):
    pts = []
    for c in [o] + list(o.children_recursive):
        if c.type == "MESH":
            pts += [c.matrix_world @ Vector(v) for v in c.bound_box]
    if not pts:
        continue
    # Blender is z-up; glTF/three is y-up with z = -blender y.
    xs = [p.x for p in pts]; ys = [p.z for p in pts]; zs = [-p.y for p in pts]
    print("SIZE %s %.2f %.2f %.2f %.2f %.2f %.2f" % (o.name, min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)))

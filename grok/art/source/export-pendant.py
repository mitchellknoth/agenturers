"""Bake the editable drop into the faceted geometry used by both earrings.

Run in Blender 4.5 background mode or Python with the matching bpy package.
The editor is not part of the game build.
"""

import json
from pathlib import Path

import bpy

NAME = "Lilac drop"
HERE = Path(__file__).resolve().parent


def srgb(x):
    x = max(0, min(1, x))
    return round(255 * (12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055))


def export(file):
    # Bake transforms and modifiers in the evaluated scene. Share corners,
    # keeping a separate color per triangle for the game's flat facets.
    graph = bpy.context.evaluated_depsgraph_get()
    vertices, palette, facets = {}, {}, []
    for original in sorted(bpy.data.collections[NAME].all_objects, key=lambda ob: ob.name):
        if original.type != "MESH" or original.hide_render:
            continue
        obj = original.evaluated_get(graph)
        mesh = obj.to_mesh()
        mesh.calc_loop_triangles()
        for triangle in mesh.loop_triangles:
            rgb = mesh.materials[triangle.material_index].diffuse_color[:3]
            color = bytes(srgb(x) for x in rgb).hex()
            triple = []
            for i in triangle.vertices:
                x, y, z = obj.matrix_world @ mesh.vertices[i].co
                key = tuple(round(10000 * v) for v in (x, z, -y))
                triple.append(vertices.setdefault(key, len(vertices)))
            if len(set(triple)) < 3:
                raise ValueError(f"Collapsed facet in {original.name}")
            facets.append([*triple, palette.setdefault(color, len(palette))])
        obj.to_mesh_clear()
    out = {"palette": list(palette), "points": list(vertices), "facets": facets}
    if not facets:
        raise ValueError("The pendant collection is empty")
    Path(file).write_text(json.dumps(out, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Exported {len(vertices)} corners and {len(facets)} triangles")


if __name__ == "__main__":
    if not bpy.app.background:
        raise RuntimeError("Run the exporter in a separate background Blender process")
    bpy.ops.wm.open_mainfile(filepath=str(HERE / "runekeeper.blend"), use_scripts=False)
    export(HERE.parents[1] / "actors" / "rune-drop.json")

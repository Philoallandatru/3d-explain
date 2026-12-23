"""STEP and part index for physical SSD assemblies."""

import csv

import cadquery as cq

BOUND_KEYS = ("xmin", "ymin", "zmin", "xmax", "ymax", "zmax")


def write_step(path, parts, materials):
    assembly = cq.Assembly(name=path.stem)
    groups = {}
    for part in parts:
        if part.group not in groups:
            groups[part.group] = cq.Assembly(name=part.group + "_group")
        rgb = materials[part.material][0]
        color = cq.Color(*(int(rgb[i:i+2], 16) / 255 for i in (0, 2, 4)))
        groups[part.group].add(part.shape, name=part.id, color=color)
    for branch in groups.values():
        assembly.add(branch)
    assembly.export(str(path), exportType="STEP")


def write_inventory(path, parts):
    extended = any(part.stack for part in parts)
    with path.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file)
        fields = ("layer", "role", "net") if extended else ()
        writer.writerow(["id", "label", "scene", "group", "basis", *(key + "_mm" for key in BOUND_KEYS), *fields])
        for part in parts:
            box = part.shape.BoundingBox()
            writer.writerow([part.id, part.label, part.view, part.group, part.zone,
                             *(round(getattr(box, key), 4) for key in BOUND_KEYS),
                             *((part.stack or {}).get(key, "") for key in fields)])

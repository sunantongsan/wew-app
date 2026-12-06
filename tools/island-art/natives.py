"""Bake the islanders (native warriors and their chief) who defend the ore isles.

python3 tools/island-art/natives.py -- OUTPUT_DIR   (needs the bpy module or Blender)
Then pack with: python3 tools/island-art/pack_natives.py OUTPUT_DIR
"""
from pathlib import Path
import sys
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
exec(compile((here/'waterfront.py').read_text().split('# Close-set')[0],'waterfront.py','exec'))

# Blender 5 renders every material through nodes, so also set the Principled base colour.
_flat=material
def material(color):
    m=_flat(color)
    if m.node_tree and 'Principled BSDF' in m.node_tree.nodes:
        bsdf=m.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value=m.diffuse_color
        bsdf.inputs['Roughness'].default_value=.9
    return m

from crew_cast import bake_natives
bake_natives(OUT,material)

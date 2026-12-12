"""Classify the island render into a coarse grid: s = sand (beach), g = grass (inland), w = water, . = other."""
from PIL import Image

CELL = 16


def classify(path):
    im = Image.open(path).convert('RGBA')
    w, h = im.width // CELL, im.height // CELL
    sm = im.resize((w, h), Image.BOX)
    rows = []
    for y in range(h):
        row = ''
        for x in range(w):
            r, g, b, a = sm.getpixel((x, y))
            if a < 230 or b > r:
                row += 'w'
            elif r > 195 and g > 180 and r - b > 40:
                row += 's'
            elif g > r + 15 and g > b + 40:
                row += 'g'
            else:
                row += '.'
        rows.append(row)
    return {'cell': CELL, 'w': w, 'h': h, 'rows': rows}


if __name__ == '__main__':
    import sys
    m = classify(sys.argv[1])
    print('\n'.join(m['rows']))

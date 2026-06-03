#!/usr/bin/env python3
"""
Generate climbing fulcrum SVG vector images — rounded geometric shapes.
- 支点4-6: Rounded triangles (equilateral, tall isosceles, right-leaning)
- 支点7-10: Rounded quadrilaterals (square, rectangle, rhombus, trapezoid)
- 支点X-1: solid color, no border
- 支点X-2: white expanded border for drag hint
- Gray dot(s) indicate capacity: 1 dot = 1 limb, 2 dots = 2 limbs, 3 dots = 3 limbs
"""

import numpy as np
import math
import os

OUT_DIR = "/Users/pellypa/ai-project/WeixinProject/climbing/assets"

COLORS = [
    ((240, 160, 60),   "orange"),
    ((180, 120, 220),  "purple"),
    ((240, 220, 60),   "yellow"),
    ((60, 200, 200),    "teal"),
    ((240, 120, 180),  "pink"),
    ((180, 140, 100),  "brown"),
    ((160, 220, 80),   "lime"),
]

# Capacity (number of limbs each fulcrum supports)
CAPACITIES = [1, 2, 1, 3, 2, 1, 2]  # 支点4 through 支点10

DOT_COLOR = (180, 180, 180)  # Gray dot RGB


# ─── Shape definitions: return list of (x, y) vertices in CCW order ───

def equilateral_triangle(size):
    """Equilateral triangle pointing up, centered at origin."""
    h = size * math.sqrt(3) / 2
    return [
        (0, h * 0.65),                    # top
        (-size / 2, -h * 0.35),           # bottom-left
        (size / 2, -h * 0.35),            # bottom-right
    ]


def tall_isosceles_triangle(size):
    """Tall isosceles triangle pointing up."""
    h = size * 1.15
    return [
        (0, h * 0.55),
        (-size * 0.38, -h * 0.45),
        (size * 0.38, -h * 0.45),
    ]


def rightish_triangle(size):
    """Right-leaning scalene triangle."""
    return [
        (size * 0.4, size * 0.5),
        (-size * 0.5, size * 0.1),
        (-size * 0.3, -size * 0.5),
    ]


def square_shape(size):
    """Square, slightly rotated for visual interest."""
    angle = math.radians(8)
    pts = []
    for sx, sy in [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)]:
        rx = sx * math.cos(angle) - sy * math.sin(angle)
        ry = sx * math.sin(angle) + sy * math.cos(angle)
        pts.append((rx * size, ry * size))
    return pts


def rectangle_landscape(size):
    """Landscape rectangle (wider than tall), slightly rotated."""
    angle = math.radians(-5)
    w = size * 1.3
    h = size * 0.7
    pts = []
    for sx, sy in [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)]:
        rx = sx * w * math.cos(angle) - sy * h * math.sin(angle)
        ry = sx * w * math.sin(angle) + sy * h * math.cos(angle)
        pts.append((rx, ry))
    return pts


def rhombus_shape(size):
    """Diamond / rhombus."""
    return [
        (0, size * 0.6),
        (size * 0.5, 0),
        (0, -size * 0.6),
        (-size * 0.5, 0),
    ]


def trapezoid_shape(size):
    """Trapezoid — wide top, narrower bottom."""
    top_w = size * 0.55
    bottom_w = size * 0.35
    h = size * 0.8
    return [
        (-top_w, h * 0.5),    # top-left
        (top_w, h * 0.5),     # top-right
        (bottom_w, -h * 0.5), # bottom-right
        (-bottom_w, -h * 0.5),# bottom-left
    ]


TRIANGLE_SHAPES = [equilateral_triangle, tall_isosceles_triangle, rightish_triangle]
QUAD_SHAPES = [square_shape, rectangle_landscape, rhombus_shape, trapezoid_shape]
SHAPE_DEFS = TRIANGLE_SHAPES + QUAD_SHAPES  # 7 shapes


# ─── Rounded-corner polygon generation ───

def generate_rounded_polygon(base_vertices, corner_radius_ratio=0.18, n_pts=80):
    """
    Generate a closed polygon with rounded corners from base vertices.

    Uses quadratic Bezier arcs at each corner. The corner radius is determined
    by corner_radius_ratio * min_edge_length, clamped to avoid overlaps.
    """
    n = len(base_vertices)

    # Compute edges
    edges = []
    for i in range(n):
        v = base_vertices[i]
        v_next = base_vertices[(i + 1) % n]
        dx = v_next[0] - v[0]
        dy = v_next[1] - v[1]
        length = math.sqrt(dx * dx + dy * dy)
        edges.append((v, v_next, length, dx / length if length > 0 else 0,
                       dy / length if length > 0 else 0))

    min_edge = min(e[2] for e in edges)
    if min_edge < 1:
        # Degenerate — fall back to raw vertices
        return [(v[0], v[1]) for v in base_vertices]

    radius = min_edge * corner_radius_ratio * 1.8  # amplify for visible rounding
    radius = max(radius, 5)

    arc_pts_per_corner = max(4, int(n_pts / (n * 2)))
    result = []

    for i in range(n):
        prev_edge = edges[(i - 1) % n]
        curr_edge = edges[i]

        v = curr_edge[0]  # corner vertex

        # Clamp tangent distances
        t_in = min(radius, prev_edge[2] * 0.45)
        t_out = min(radius, curr_edge[2] * 0.45)

        # Tangent point on incoming edge (reverse direction)
        t1_x = v[0] - prev_edge[3] * t_in
        t1_y = v[1] - prev_edge[4] * t_in

        # Tangent point on outgoing edge
        t2_x = v[0] + curr_edge[3] * t_out
        t2_y = v[1] + curr_edge[4] * t_out

        # Quadratic Bezier arc: (1-t)²·P0 + 2(1-t)t·P1 + t²·P2
        # P0 = t1 (incoming tangent), P1 = v (corner vertex — control point),
        # P2 = t2 (outgoing tangent)
        for j in range(arc_pts_per_corner):
            t = j / arc_pts_per_corner
            bx = (1 - t) ** 2 * t1_x + 2 * (1 - t) * t * v[0] + t ** 2 * t2_x
            by = (1 - t) ** 2 * t1_y + 2 * (1 - t) * t * v[1] + t ** 2 * t2_y
            result.append((bx, by))

    return result


# ─── Smooth SVG path ───

def polygon_to_smooth_svg_path(polygon, closed=True):
    """
    Convert polygon vertices to a smooth SVG path using Catmull-Rom → cubic Bezier.
    """
    pts = polygon
    n_pts = len(pts)
    if n_pts < 3:
        return ""

    if closed:
        ring = pts + pts[:3]
    else:
        ring = pts

    d_parts = []
    d_parts.append(f"M {ring[0][0]:.2f} {ring[0][1]:.2f}")

    for i in range(len(ring) - 3):
        p0 = ring[i]
        p1 = ring[i + 1]
        p2 = ring[i + 2]
        p3 = ring[i + 3]

        cp1x = p1[0] + (p2[0] - p0[0]) / 6.0
        cp1y = p1[1] + (p2[1] - p0[1]) / 6.0
        cp2x = p2[0] - (p3[0] - p1[0]) / 6.0
        cp2y = p2[1] - (p3[1] - p1[1]) / 6.0

        d_parts.append(f"C {cp1x:.2f} {cp1y:.2f} {cp2x:.2f} {cp2y:.2f} {p2[0]:.2f} {p2[1]:.2f}")

    if closed:
        d_parts.append("Z")

    return " ".join(d_parts)


# ─── Dot position helpers ───

def get_dot_positions(capacity, bbox_w, bbox_h):
    """
    Return list of (cx, cy) positions for gray capacity dots,
    centered within a bounding box of the given size.
    Positions are relative to shape center (0, 0).
    """
    dot_r = bbox_w * 0.06  # dot radius ≈ 6% of shape width
    spacing = dot_r * 3.0  # spacing between dots

    if capacity == 1:
        return [(0, 0)]
    elif capacity == 2:
        return [(-spacing / 2, 0), (spacing / 2, 0)]
    elif capacity == 3:
        # Triangle arrangement: 1 on top, 2 on bottom
        return [
            (0, spacing * 0.55),
            (-spacing / 2, -spacing * 0.45),
            (spacing / 2, -spacing * 0.45),
        ]
    else:
        return [(0, 0)] * capacity


def make_dot_svg_elements(capacity, bbox_w):
    """
    Return SVG <circle> elements for gray capacity dots.
    Positions are relative to the shifted SVG coordinate system
    (centered at origin after viewBox shift).
    """
    dot_r = bbox_w * 0.06
    gr, gg, gb = DOT_COLOR
    positions = get_dot_positions(capacity, bbox_w, bbox_w)  # use width for proportions

    elements = []
    for dx, dy in positions:
        elements.append(
            f'  <circle cx="{dx:.1f}" cy="{dy:.1f}" r="{dot_r:.1f}" '
            f'fill="rgb({gr},{gg},{gb})"/>'
        )
    return elements


# ─── SVG generation ───

def make_svg(polygon, color_rgb, capacity=1, stroke_width=0):
    """
    Create SVG string for a fulcrum.
    stroke_width=0 → -1 version (solid fill only)
    stroke_width>0 → -2 version (white expanded border underneath)
    capacity: number of gray dots to draw (1, 2, or 3)
    """
    xs = [p[0] for p in polygon]
    ys = [p[1] for p in polygon]
    cx = sum(xs) / len(xs)
    cy = sum(ys) / len(ys)

    if stroke_width > 0:
        # Expand polygon outward for white border
        expansion = 1.0 + stroke_width / max(max(xs) - min(xs), max(ys) - min(ys)) * 2.0
        expanded_poly = [(cx + (x - cx) * expansion, cy + (y - cy) * expansion)
                         for x, y in polygon]
        ex = [p[0] for p in expanded_poly]
        ey = [p[1] for p in expanded_poly]
        all_x = xs + ex
        all_y = ys + ey
    else:
        all_x = xs
        all_y = ys

    min_x, max_x = min(all_x), max(all_x)
    min_y, max_y = min(all_y), max(all_y)
    bbox_w = max_x - min_x
    bbox_h = max_y - min_y

    pad = 8
    vb_x = min_x - pad
    vb_y = min_y - pad
    vb_w = bbox_w + 2 * pad
    vb_h = bbox_h + 2 * pad

    # Shift to viewBox center
    vbc_x = (min_x + max_x) / 2
    vbc_y = (min_y + max_y) / 2
    shifted = [(x - vbc_x, y - vbc_y) for x, y in polygon]
    path_d = polygon_to_smooth_svg_path(shifted, closed=True)

    r, g, b = color_rgb
    dot_elements = make_dot_svg_elements(capacity, bbox_w)

    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        f'<svg xmlns="http://www.w3.org/2000/svg"'
        f' viewBox="{vb_x - vbc_x:.1f} {vb_y - vbc_y:.1f} {vb_w:.1f} {vb_h:.1f}"'
        f' width="{int(vb_w)}" height="{int(vb_h)}">',
    ]

    if stroke_width > 0:
        # White border — expanded path underneath
        shifted_expanded = [(x - vbc_x, y - vbc_y) for x, y in expanded_poly]
        expanded_d = polygon_to_smooth_svg_path(shifted_expanded, closed=True)
        lines.append(
            f'  <path d="{expanded_d}" fill="rgb(255,255,255)" '
            f'stroke-linejoin="round"/>'
        )
        # Color shape on top
        lines.append(
            f'  <path d="{path_d}" fill="rgb({r},{g},{b})" '
            f'stroke-linejoin="round"/>'
        )
        # Dots on top of color (not expanded)
        lines.extend(dot_elements)
    else:
        lines.append(
            f'  <path d="{path_d}" fill="rgb({r},{g},{b})" '
            f'stroke-linejoin="round"/>'
        )
        # Dots on top of color
        lines.extend(dot_elements)

    lines.append('</svg>')
    return '\n'.join(lines), (int(vb_w), int(vb_h))


# ─── Main ───

def main():
    start_idx = 4
    n_sets = 7

    for i in range(n_sets):
        set_num = start_idx + i
        color_rgb, label = COLORS[i]
        shape_func = SHAPE_DEFS[i]
        capacity = CAPACITIES[i]

        np.random.seed(set_num * 100)
        base_size = np.random.randint(90, 150)
        corner_ratio = np.random.uniform(0.15, 0.25)

        # Generate base vertices
        base_verts = shape_func(base_size)

        # Apply rounded corners
        polygon = generate_rounded_polygon(base_verts,
                                           corner_radius_ratio=corner_ratio,
                                           n_pts=80)

        shape_name = shape_func.__name__

        # ---- -1: Normal fulcrum (no border) ----
        svg1, (w1, h1) = make_svg(polygon, color_rgb, capacity=capacity, stroke_width=0)
        path1 = os.path.join(OUT_DIR, f"支点{set_num}-1.svg")
        with open(path1, 'w', encoding='utf-8') as f:
            f.write(svg1)
        print(f"Created 支点{set_num}-1.svg ({w1}x{h1}) — {label} ({shape_name}, cap={capacity})")

        # ---- -2: Highlight fulcrum (white border) ----
        svg2, (w2, h2) = make_svg(polygon, color_rgb, capacity=capacity, stroke_width=8)
        path2 = os.path.join(OUT_DIR, f"支点{set_num}-2.svg")
        with open(path2, 'w', encoding='utf-8') as f:
            f.write(svg2)
        print(f"Created 支点{set_num}-2.svg ({w2}x{h2}) — {label} ({shape_name}, cap={capacity})")

    print("\nDone! 14 SVG vector images created (7 triangles/quads × 2 versions each).")


if __name__ == '__main__':
    main()

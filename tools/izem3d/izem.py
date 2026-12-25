# Izem en 3D (Blender/Cycles) : modèle original procédural, rendu par couches (corps, bras, tête).
import bpy, math, sys, json
import numpy as np
from mathutils import Vector, Matrix, noise, Euler

rng = np.random.default_rng(7)
D = bpy.data


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.addons.get('cycles') or bpy.ops.preferences.addon_enable(module='cycles')


# ---------- Matières ----------
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (1,)


def mat(name, color, rough=.3, metal=0, coat=0, coat_rough=.05, emit=None, emit_s=0, sheen=0, sheen_tint=None, sss=0, bump=None):
    m = D.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    S = b.inputs
    S['Base Color'].default_value = srgb(color)
    S['Roughness'].default_value = rough
    S['Metallic'].default_value = metal
    S['Coat Weight'].default_value = coat
    S['Coat Roughness'].default_value = coat_rough
    if sss:
        S['Subsurface Weight'].default_value = sss
        S['Subsurface Radius'].default_value = (.12, .1, .09)
        S['Subsurface Scale'].default_value = .25
    if emit:
        S['Emission Color'].default_value = srgb(emit)
        S['Emission Strength'].default_value = emit_s
    if sheen:
        S['Sheen Weight'].default_value = sheen
        S['Sheen Roughness'].default_value = .35
        S['Sheen Tint'].default_value = srgb(sheen_tint)
    if bump:
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = bump[0]; n.inputs['Detail'].default_value = 6
        k = nt.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value = bump[1]; k.inputs['Distance'].default_value = .02
        nt.links.new(n.outputs[0], k.inputs['Height']); nt.links.new(k.outputs[0], S['Normal'])
    return m


# ---------- Géométrie ----------
def mesh(name, v, f, m, smooth=True, parent=None):
    me = D.meshes.new(name)
    me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, q)) for q in f])
    me.update()
    if smooth: me.shade_smooth()
    o = D.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(m)
    if parent: o.parent = parent
    return o


def grid_faces(nu, nv, wrap_u=True):
    f = []
    for j in range(nv - 1):
        for i in range(nu if wrap_u else nu - 1):
            a, b = j * nu + i, j * nu + (i + 1) % nu
            f.append((a, b, b + nu, a + nu))
    return f


spow = lambda x, p: np.sign(x) * np.abs(x) ** p


def superell(name, a, b, c, n1, n2, m, nu=128, nv=72, parent=None, loc=(0, 0, 0)):
    """Superellipsoïde : n1 = arrondi vertical, n2 = arrondi horizontal (2 = ellipsoïde, plus grand = plus carré)."""
    u = np.linspace(0, 2 * np.pi, nu, endpoint=False)
    w = np.linspace(-np.pi / 2, np.pi / 2, nv)
    V = []
    for t in w:
        ct, st = spow(np.cos(t), 2 / n1), spow(np.sin(t), 2 / n1)
        V += list(zip(loc[0] + a * ct * spow(np.cos(u), 2 / n2), loc[1] + b * ct * spow(np.sin(u), 2 / n2), loc[2] + np.full(nu, c * st)))
    return mesh(name, V, grid_faces(nu, nv), m, parent=parent)


def curve(name, pts, radii, m, cyclic=False, parent=None, res=10, fill=True, bez=True):
    cu = D.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = res; cu.use_fill_caps = fill
    sp = cu.splines.new('BEZIER' if bez else 'POLY')
    P = sp.bezier_points if bez else sp.points
    P.add(len(pts) - 1)
    for p, q, r in zip(P, pts, radii):
        p.co = tuple(q) if bez else (*q, 1)
        p.radius = r
        if bez: p.handle_left_type = p.handle_right_type = 'AUTO'
    sp.use_cyclic_u = cyclic
    if bez: sp.resolution_u = 24
    else: sp.use_smooth = True
    cu.materials.append(m)
    o = D.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o


def ball(name, loc, r, m, parent=None, seg=48):
    r = (r, r, r) if np.isscalar(r) else r
    return superell(name, *r, 2, 2, m, seg, seg // 2, parent, loc)


def empty(name, loc=(0, 0, 0), parent=None):
    o = D.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.location = loc
    if parent: o.parent = parent
    return o


def fur(name, roots, normals, length, m, radius=.006, droop=.25, curl=.5, parent=None, n=5):
    N = len(roots)
    h = D.hair_curves.new(name); h.add_curves([n] * N)
    P = np.zeros((N, n, 3))
    jit = rng.normal(0, curl, (N, 3)); L = length * rng.uniform(.6, 1.1, N)[:, None]
    d = normals + jit * .55; d /= np.linalg.norm(d, axis=1)[:, None]
    side = rng.normal(0, 1, (N, 3))
    for k in range(n):
        t = k / (n - 1)
        P[:, k] = roots + d * L * t + np.array([0, 0, -1]) * droop * L * t ** 2 + side * L * .22 * np.sin(t * 3.0) * t
    h.position_data.foreach_set('vector', P.astype(np.float32).ravel())
    ra = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT')
    t = np.tile(1 - np.linspace(0, 1, n) ** 1.5 * .85, N)
    ra.data.foreach_set('value', (radius * t).astype(np.float32))
    h.materials.append(m)
    o = D.objects.new(name, h); bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o


# ---------- Izem ----------
HA, HB, HC, HN1, HN2 = 1.02, .88, .82, 2.5, 2.45     # tête
HEAD_Z = 2.34
VZ = -.05                                             # centre vertical de la visière


def head_y(x, z):
    """Surface avant de la tête (y négatif) en (x, z)."""
    hz = np.clip(1 - np.abs(z / HC) ** HN1, 0, None) ** (1 / HN1)          # rayon relatif à cette hauteur
    r = np.clip(hz ** HN2 - np.abs(x / HA) ** HN2, 0, None)
    return -HB * r ** (1 / HN2)


BODY = [(.30, 0), (.31, .16), (.36, .30), (.50, .44), (.72, .565), (.95, .625), (1.17, .60), (1.36, .50), (1.50, .36), (1.58, .22), (1.60, 0)]


def body_r(z):
    zz, rr = zip(*BODY)
    from numpy import interp
    # lissage de Catmull-Rom échantillonné finement
    T = np.linspace(0, len(BODY) - 1, 400); P = np.array(BODY)
    out = []
    for t in T:
        i = min(int(t), len(BODY) - 2); u = t - i
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        out.append(.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3))
    out = np.array(out)
    return np.interp(z, np.maximum.accumulate(out[:, 0]), np.clip(out[:, 1], 0, None))


BD = .92  # profondeur du corps


def body_y(x, z):
    return -BD * np.sqrt(np.clip(body_r(z) ** 2 - x ** 2, 0, None))


def build(xmas=True):
    M = dict(
        white=mat('blanc', '#f3f6fa', .22, coat=1, coat_rough=.03, sss=.05),
        navy=mat('marine', '#1b2f5e', .28, coat=.8),
        teal=mat('turquoise', '#16b5b0', .26, coat=.8, sss=.05),
        glass=mat('visiere', '#04070d', .06, coat=1, coat_rough=.01),
        shield=mat('bouclier', '#12a9b8', .25, coat=1),
        check=mat('coche', '#ffffff', .3, coat=.6, emit='#ffffff', emit_s=.25),
        glow=mat('lueur', '#2ad4c0', .4, emit='#38f0e0', emit_s=5),
        velvet=mat('velours', '#b80d1c', .75, sheen=1, sheen_tint='#ff7a7a', bump=(38, .25)),
        fur=mat('fourrure', '#ffffff', .85, emit='#fff6ee', emit_s=.20),
        furbase=mat('fourrure_base', '#ffffff', .95, emit='#fff6ee', emit_s=.12),
    )
    parts = {'body': [], 'arm': [], 'head': []}

    # Corps
    nz, nu = 120, 128
    u = np.linspace(0, 2 * np.pi, nu, endpoint=False)
    Z = .30 + (1.30) * (1 - np.cos(np.linspace(0, np.pi, nz))) / 2
    V = [(body_r(z) * math.cos(a), BD * body_r(z) * math.sin(a), z) for z in Z for a in u]
    parts['body'].append(mesh('corps', V, grid_faces(nu, nz), M['white']))
    # Anneau de sustentation lumineux
    a = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    ring = lambda r, z, rad, m, n: curve(n, [(r * math.cos(t), BD * r * math.sin(t), z) for t in a], [rad] * 48, m, True)
    parts['body'] += [ring(.40, .355, .036, M['navy'], 'socle'), ring(.27, .27, .034, M['glow'], 'propulsion')]
    # Cou
    parts['body'] += [ring(.26, 1.585, .055, M['teal'], 'cou')]
    # Ceinture fine (panneau) marine
    zb = .60
    parts['body'].append(curve('joint', [(body_r(zb) * 1.001 * math.cos(t), BD * body_r(zb) * 1.001 * math.sin(t), zb) for t in a], [.011] * 48, M['navy'], True))

    # Bouclier : plaque bombée posée sur la poitrine
    sh = lambda t: (  # contour paramétrique du bouclier (demi-largeur en fonction de la hauteur, 0 = haut, 1 = pointe)
        .235 * (1 if t < .42 else math.sqrt(max(0, 1 - ((t - .42) / .58) ** 2.1))))
    SZ, SHH = 1.17, .54
    rows, cols, V, off = 48, 41, [], .045
    for j in range(rows):
        t = j / (rows - 1); w = max(sh(t), .002)
        for i in range(cols):
            s = -1 + 2 * i / (cols - 1); x = s * w
            top = .035 * (1 - abs(s)) if t < .3 else 0
            z = SZ - t * SHH + top * (1 - t / .3) if t < .3 else SZ - t * SHH
            edge = min(1 - abs(s), t * 2.4 + .0, (1 - t) * 2.4 + .02); e = min(1, max(0, edge) / .16)
            V.append((x, float(body_y(x, z)) - off * math.sqrt(1 - (1 - e) ** 2) + .006, z))
    F = [(j * cols + i, (j + 1) * cols + i, (j + 1) * cols + i + 1, j * cols + i + 1) for j in range(rows - 1) for i in range(cols - 1)]
    parts['body'].append(mesh('bouclier', V, F, M['shield']))
    ck = [(-.105, .925), (-.03, .845), (.115, 1.025)]
    parts['body'].append(curve('coche', [(x, float(body_y(x, z)) - off - .012, z) for x, z in ck], [.027] * 3, M['check'], bez=False))

    # Main : paume et doigts fusionnés (axe +Z, paume vers -Y)
    def hand():
        bpy.ops.object.select_all(action='DESELECT')
        obs = [ball('p', (0, 0, .10), (.135, .092, .13), M['teal']), ball('p', (0, 0, .02), (.105, .085, .09), M['teal'])]
        for x, l, tilt in [(-.092, .15, -.16), (0, .185, 0), (.092, .15, .16)]:
            d = Vector((math.sin(tilt), -.16, math.cos(tilt))).normalized()
            for k in range(22): obs.append(ball('d', Vector((x, 0, .13)) + d * l * k / 21, .056 - .0002 * k, M['teal'], seg=20))
        d = Vector((-.86, -.22, .46)).normalized()
        for k in range(22): obs.append(ball('d', Vector((-.05, -.02, .06)) + d * .17 * k / 21, .053, M['teal'], seg=20))
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.join()
        o = obs[0]
        r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .008; r.use_smooth_shade = True
        s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 14
        return o

    def arm(side, up, sway=0):
        """side = +1 : à droite de l'image ; up = 0 (au repos) → 1 (levé)."""
        obs = []
        S = Vector((side * .60, -.02, 1.33))
        # angles mesurés depuis la verticale basse, vers l'extérieur
        a1 = math.radians(24 + 78 * up); a2 = math.radians(4 + 152 * up + sway)
        E = S + Vector((side * math.sin(a1), -.10 - .10 * up, -math.cos(a1))).normalized() * .33
        W = E + Vector((side * math.sin(a2), -.22 - .1 * up, -math.cos(a2))).normalized() * .30
        obs.append(ball('epaule', S, (.150, .150, .150), M['navy']))
        obs.append(curve('bras', [S.lerp(E, .22), E, E.lerp(W, .55), W], [.118, .128, .138, .150], M['white'], res=16))
        d = (W - E).normalized()
        q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        # poignet
        cu = curve('poignet', [(.128 * math.cos(t), .128 * math.sin(t), 0) for t in a], [.040] * 48, M['navy'], True)
        cu.matrix_world = Matrix.Translation(W) @ q; obs.append(cu)
        h = hand()
        # paume tournée vers la caméra : repère (x = côté, -y = caméra, z = avant-bras)
        zc = d; yc = Vector((0, 1, 0)); yc = (yc - zc * yc.dot(zc)).normalized(); xc = yc.cross(zc)
        R = Matrix((xc, yc, zc)).transposed().to_4x4()
        mir = Matrix.Scale(-1, 4, (1, 0, 0)) if side * (1 if up < .4 else 1) < 0 else Matrix.Identity(4)
        h.matrix_world = Matrix.Translation(W - d * .01) @ R @ mir @ Matrix.Scale(1.12, 4); obs.append(h)
        return obs

    parts['body'] += arm(-1, 0)
    parts['_arm'] = arm

    # Tête (repère local : origine au centre de la tête)
    H = empty('tete', (0, 0, HEAD_Z))
    hd = parts['head']
    hd.append(superell('crane', HA, HB, HC, HN1, HN2, M['white'], 160, 96, parent=H))
    # Visière : pastille superelliptique épousant la face
    vw, vh, vn = .80, .53, 2.7
    nr, na = 40, 128
    A = np.linspace(0, 2 * np.pi, na, endpoint=False)
    V = []
    for j in range(nr):
        r = (j + .001) / (nr - 1)
        x, z = vw * r * spow(np.cos(A), 2 / vn), VZ + vh * r * spow(np.sin(A), 2 / vn)
        y = head_y(x, z) - .040 * np.sqrt(np.clip(1 - r ** 6, 0, 1)) + .012
        V += list(zip(x, y, z))
    hd.append(mesh('visiere', V, [f[::-1] for f in grid_faces(na, nr)], M['glass'], parent=H))
    x, z = vw * spow(np.cos(A), 2 / vn), VZ + vh * spow(np.sin(A), 2 / vn)
    hd.append(curve('cadre', list(zip(x, head_y(x, z) - .004, z)), [.036] * na, M['teal'], True, H, bez=False))
    # Écouteurs latéraux
    for s in (-1, 1):
        for r, dx, m in ((.255, .0, 'navy'), (.175, .055, 'teal')):
            o = superell('ecouteur', .085, r, r, 2.6, 2.2, M[m], 64, 32, parent=H, loc=(s * (HA - .005 + dx), .03, VZ + .02)); hd.append(o)
    if xmas:
        hat(H, M, hd)
    else:
        hd.append(curve('antenne', [(0, .02, HC - .03), (0, .02, HC + .20)], [.030, .024], M['navy'], parent=H))
        hd.append(ball('pied', (0, .02, HC + .0), (.12, .12, .045), M['navy'], H))
        hd.append(ball('ampoule', (0, .02, HC + .27), .095, M['glow'], H))
    return parts, H


def hat(H, M, hd):
    tilt = Matrix.Rotation(math.radians(-8), 4, 'Y') @ Matrix.Rotation(math.radians(-5), 4, 'X')
    T = empty('bonnet', (0, .03, .0), H); T.matrix_local = Matrix.Translation((0, .05, 0)) @ tilt
    base = .60
    ctrl = np.array([  # x, y, z, rayon x, rayon y
        (0, 0, base - .06, .80, .72), (0, 0, base + .08, .785, .71), (.01, .0, base + .27, .68, .63), (.09, -.01, base + .46, .52, .49),
        (.32, -.05, base + .54, .38, .37), (.60, -.12, base + .46, .29, .28), (.84, -.20, base + .32, .205, .20), (.98, -.27, base + .06, .15, .15), (1.03, -.32, base - .17, .10, .10)])
    # interpolation Catmull-Rom
    ns, nu = 150, 160
    out = []
    for t in np.linspace(0, len(ctrl) - 1, ns):
        i = min(int(t), len(ctrl) - 2); k = t - i
        p0, p1, p2, p3 = ctrl[max(i - 1, 0)], ctrl[i], ctrl[i + 1], ctrl[min(i + 2, len(ctrl) - 1)]
        out.append(.5 * ((2 * p1) + (-p0 + p2) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (-p0 + 3 * p1 - 3 * p2 + p3) * k ** 3))
    out = np.array(out); C = out[:, :3]
    tan = np.gradient(C, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]
    X = np.array([1., 0, 0]); V = []
    for j in range(ns):
        X = X - tan[j] * X.dot(tan[j]); X /= np.linalg.norm(X); Y = np.cross(tan[j], X)
        s = j / (ns - 1)
        for i in range(nu):
            a = 2 * math.pi * i / nu
            n = X * math.cos(a) + Y * math.sin(a)
            p = C[j] + X * math.cos(a) * out[j, 3] + Y * math.sin(a) * out[j, 4]
            r = out[j, 3]
            fold = noise.noise(Vector((p[0] * 2.0, p[1] * 2.0, p[2] * 3.4))) * .13 + noise.noise(Vector((p[0] * 4.6 + 5, p[1] * 4.6, p[2] * 7.5))) * .05
            # plis transversaux dans le creux du pli
            bend = math.exp(-((s - .52) / .17) ** 2)
            fold += bend * .042 * math.sin(s * 95 + 1.6 * math.sin(a)) * (0.5 + 0.5 * -n[2])
            V.append(p + n * fold * min(1, r * 1.5) * min(1, s * 7))
    hd.append(mesh('velours', V, grid_faces(nu, ns), M['velvet'], parent=T))
    # Bourrelet de fourrure
    nu2, nv2 = 200, 40
    U, W = np.linspace(0, 2 * np.pi, nu2, endpoint=False), np.linspace(0, 2 * np.pi, nv2, endpoint=False)
    def trim(u, w, k=1.0):
        cx, cy = .835 * spow(np.cos(u), 2 / 2.2), .745 * spow(np.sin(u), 2 / 2.2)
        nrm = np.stack([np.cos(u), np.sin(u), 0 * u], -1)
        off = .10 * np.cos(w) * k; z = base + .125 * np.sin(w) * k
        p = np.stack([cx + nrm[..., 0] * off, cy + nrm[..., 1] * off, z + 0 * u], -1)
        d = np.stack([nrm[..., 0] * np.cos(w), nrm[..., 1] * np.cos(w), np.sin(w)], -1)
        return p, d
    uu, ww = np.meshgrid(U, W, indexing='xy')
    P, _ = trim(uu.ravel(), ww.ravel())
    f = grid_faces(nu2, nv2) + [((nv2 - 1) * nu2 + i, (nv2 - 1) * nu2 + (i + 1) % nu2, (i + 1) % nu2, i) for i in range(nu2)]
    hd.append(mesh('bourrelet', P, f, M['furbase'], parent=T))
    N = 42000
    p, d = trim(rng.uniform(0, 2 * np.pi, N), rng.uniform(-1.9, 1.9, N))
    hd.append(fur('fourrure1', p, d, .095, M['fur'], .0055, curl=.38, parent=T))
    # Pompon
    c = np.array(out[-1, :3]) + tan[-1] * .12
    hd.append(ball('pompon', c, .17, M['furbase'], T))
    g = rng.normal(0, 1, (20000, 3)); g /= np.linalg.norm(g, axis=1)[:, None]
    hd.append(fur('fourrure2', c + g * .165, g, .13, M['fur'], .0052, droop=.12, parent=T))


# ---------- Studio ----------
def studio(w, h, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    cy = sc.cycles; cy.device = 'CPU'; cy.samples = samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02
    cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
    cy.max_bounces = 6; cy.glossy_bounces = 4; cy.diffuse_bounces = 3; cy.caustics_reflective = False; cy.caustics_refractive = False
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.render.use_persistent_data = True
    sc.view_settings.view_transform = 'Khronos PBR Neutral'
    sc.view_settings.exposure = .08
    wd = D.worlds.new('studio'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    tc, sep, rmp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB')
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], mr.inputs['Value']); nt.links.new(mr.outputs[0], rmp.inputs[0]); nt.links.new(rmp.outputs[0], bg.inputs[0])
    e = rmp.color_ramp.elements; e[0].position = .15; e[0].color = (.10, .16, .26, 1); e[1].position = .85; e[1].color = (.78, .88, 1, 1)
    bg.inputs[1].default_value = .62

    def area(loc, target, size, power, color, shape='RECTANGLE', sy=None):
        l = D.lights.new('l', 'AREA'); l.energy = power; l.color = color; l.shape = shape; l.size = size; l.size_y = sy or size
        o = D.objects.new('l', l); sc.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
    area((-3.6, -4.2, 5.4), (0, 0, 1.7), 2.6, 430, (1, .97, .93), sy=2.2)          # principale, haut gauche
    area((4.4, -3.4, 2.6), (0, 0, 1.6), 1.2, 95, (.80, .92, 1), sy=3.6).visible_glossy = False           # boîte à lumière verticale, droite
    area((3.2, 3.6, 4.0), (0, 0, 2.0), 2.0, 260, (.55, .95, 1))                     # contre-jour turquoise
    area((-3.8, 2.8, 2.2), (0, 0, 1.6), 1.6, 170, (.70, .80, 1))                    # contre-jour bleu
    area((0, -3.0, -1.6), (0, 0, 1.2), 2.4, 26, (.60, .95, .95)).visible_glossy = False  # rebond bas, sans reflet

    cam = D.cameras.new('cam'); cam.lens = 85; cam.sensor_width = 36; cam.sensor_fit = 'HORIZONTAL'
    co = D.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    tgt = Vector((.05, 0, 1.80)); dist = 9.2; el = math.radians(7)
    co.location = tgt + Vector((0, -dist * math.cos(el), dist * math.sin(el)))
    co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
    return co


def show(parts, only):
    for k, L in parts.items():
        if k.startswith('_'): continue
        for o in L: o.visible_camera = (k in only)


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def eyes(H, mode='open'):
    """Yeux réels (émission) pour les rendus de présentation."""
    m = mat('yeux', '#04252b', .4, emit='#27e2f5', emit_s=2.2)
    out = []
    for s in (-1, 1):
        n = 40; V = []; w, h = .098, .165
        for j in range(12):
            r = (j + .001) / 11
            for i in range(n):
                t = 2 * math.pi * i / n; x = s * .30 + w * r * float(spow(np.cos(t), 2 / 2.5)); z = VZ + .02 + h * r * float(spow(np.sin(t), 2 / 2.5))
                V.append((x, float(head_y(x, z)) - .034 - .012 * (1 - r ** 4), z))
        out.append(mesh('oeil', V, [f[::-1] for f in grid_faces(n, 12)], m, parent=H))
    return out


if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'test':
        xmas = sys.argv[2] == '1'; w = int(sys.argv[3]); smp = int(sys.argv[4]); up = float(sys.argv[5]); yaw = float(sys.argv[6]); out = sys.argv[7]
        reset(); parts, H = build(xmas); studio(w, int(w * 7 / 6), smp)
        parts['arm'] = parts['_arm'](1, up); parts['head'] += eyes(H)
        H.rotation_euler = Euler((math.radians(float(sys.argv[8]) if len(sys.argv) > 8 else 0), 0, math.radians(yaw)))
        render(out)

    if mode == 'layers':
        import os, time
        from bpy_extras.object_utils import world_to_camera_view
        xmas = sys.argv[2] == '1'; W = 520; smp = 56; out = sys.argv[3]; os.makedirs(out, exist_ok=True)
        reset(); parts, H = build(xmas); cam = studio(W, int(W * 7 / 6), smp); sc = bpy.context.scene
        if False:   # (remplacé par arms2) le corps et le bras servent aux deux versions
            rest = parts['_arm'](1, 0); parts['arm'] = rest
            show(parts, ['body']); render(f'{out}/body.png')
            for i, (up, sw) in enumerate([(0, 0), (.2, 0), (.42, 0), (.64, 0), (.84, 0), (1, 0), (1, 17), (1, -17)]):
                for o in parts['arm']: D.objects.remove(o, do_unlink=True)
                parts['arm'] = parts['_arm'](1, up, sw); show(parts, ['arm']); render(f'{out}/arm{i}.png'); print('bras', i, flush=True)
            for o in parts['arm']: D.objects.remove(o, do_unlink=True)
        parts['arm'] = parts['_arm'](1, 0); show(parts, ['head'])
        E = {}
        for r, pitch in enumerate((-11, 0, 11)):          # -11 = regarde vers le haut
            for c in range(9):
                t = time.time(); yaw = (c - 4) * 7.5
                H.rotation_euler = Euler((math.radians(pitch), 0, math.radians(yaw))); bpy.context.view_layer.update()
                pts = []
                for sx in (-1, 1):
                    q = []
                    for dx, dz in ((0, 0), (-.05, 0), (.05, 0), (0, -.05), (0, .05)):
                        x, z = sx * .30 + dx, VZ + .02 + dz
                        v = world_to_camera_view(sc, cam, H.matrix_world @ Vector((x, float(head_y(x, z)) - .036, z)))
                        q.append((v.x * W, (1 - v.y) * int(W * 7 / 6)))
                    pts.append([round(q[0][0], 2), round(q[0][1], 2), round(math.dist(q[1], q[2]) / .1, 2), round(math.dist(q[3], q[4]) / .1, 2)])
                E[f'{r},{c}'] = pts
                render(f'{out}/head_{r}_{c}.png'); print('tete', r, c, round(time.time() - t, 1), flush=True)
        json.dump(E, open(f'{out}/eyes.json', 'w'))

    if mode == 'arms':
        out = sys.argv[2]
        for i, (up, sw) in enumerate([(0, 0), (.2, 0), (.42, 0), (.64, 0), (.84, 0), (1, 0), (1, 17), (1, -17)]):
            reset()
            for coll in (D.objects, D.meshes, D.materials, D.curves, D.hair_curves): 
                for x in list(coll): coll.remove(x)
            parts, H = build(False); studio(520, 606, 56); bpy.context.scene.render.use_persistent_data = False
            parts['arm'] = parts['_arm'](1, up, sw); show(parts, ['arm']); render(f'{out}/arm{i}.png')
            if i == 0: show(parts, ['body']); render(f'{out}/body.png')

    if mode == 'arms2':
        out = sys.argv[2]; reset(); parts, H = build(False); studio(520, 606, 56); bpy.context.scene.render.use_persistent_data = False
        # corps : la tête projette son ombre mais, un peu réduite, ne mord pas dans le cou
        H.scale = (.87,) * 3; parts['arm'] = parts['_arm'](1, 0); show(parts, ['body']); render(f'{out}/body.png')
        # bras : tête absente, corps en découpe (rien de ce qui est enfoui n'apparaît)
        for o in parts['head']: o.hide_render = True
        show(parts, ['body', 'arm'])
        for o in parts['body']: o.is_holdout = True
        for i, (up, sw) in enumerate([(0, 0), (.2, 0), (.42, 0), (.64, 0), (.84, 0), (1, 0)]):
            for o in parts['arm']: D.objects.remove(o, do_unlink=True)
            parts['arm'] = parts['_arm'](1, up, sw); render(f'{out}/arm{i}.png'); print('bras', i, flush=True)

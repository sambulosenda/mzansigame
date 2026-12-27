"""
The street trees computers show. The models are by Poly Haven (CC0), with every leaf a shape of its own: far too much to draw.
Here the trunk and boughs are thinned out, and the leaves become cards that carry pictures of the tree's own twigs, hung
where the model has leaves.

    python3 -m venv v && v/bin/pip install bpy pillow scipy
    v/bin/python pipeline/trees.py fetch WORK && v/bin/python pipeline/trees.py make WORK

Writes public/fine/trees.json (the shapes), trees.webp (twigs) and bark.webp. Heights are 1, so the game sets the real one.
"""
import base64, json, os, sys, urllib.request
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ACROSS, DOWN, CELL, PAD, TWIGS = 4, 3, 512, 6, 4
STEP = 1 / 20000

# name: (model, cards near and far, triangles in the wood near and far, how much of a clump its pictures show: less makes bigger leaves)
TREES = {
    'broad': ('jacaranda_tree', (900, 230), (2600, 320), 0.42),
    'slim': ('tree_small_02', (760, 200), (2000, 260), 0.8),
    'gnarled': ('island_tree_02', (820, 210), (2400, 320), 1),
}

def fetch(work):
    get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch'}), timeout=300).read()
    for n, *_ in TREES.values():
        d = f'{work}/{n}'
        if os.path.exists(f'{d}/ok'): continue
        g = json.loads(get(f'https://api.polyhaven.com/files/{n}'))['gltf']['1k']['gltf']
        for u, p in [(g['url'], f'{d}/{n}.gltf')] + [(v['url'], f'{d}/{k}') for k, v in g['include'].items()]:
            os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(get(u))
        open(f'{d}/ok', 'w').close(); print('fetched', n)

def make_one(work, name):
    """Thins out one tree. Writes its numbers and pictures to the work folder, so the trees can be made side by side."""
    import bpy, numpy as np
    from mathutils import Vector
    from PIL import Image
    from scipy.cluster.vq import kmeans2
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    model, cards, wood, show = TREES[name]
    rng = np.random.default_rng(7)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{work}/{model}/{model}.gltf')
    tree = next(o for o in bpy.data.objects if o.type == 'MESH'); me = tree.data
    me.calc_loop_triangles()
    P = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    T = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
    L = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('loops', L); L = L.reshape(-1, 3)
    M = np.empty(len(me.loop_triangles), 'i4'); me.loop_triangles.foreach_get('material_index', M)
    UV = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers.active.data.foreach_get('uv', UV); UV = UV.reshape(-1, 2)
    names = [m.name for m in me.materials]; leafy = next(i for i, n in enumerate(names) if 'leaves' in n)
    high = P[:, 2].max() - P[:, 2].min(); foot = np.array([0, 0, P[:, 2].min()])

    file = json.load(open(f'{work}/{model}/{model}.gltf'))
    def picture(material):
        m = next(m for m in file['materials'] if m['name'] == material)
        return f"{work}/{model}/{file['images'][file['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['uri']}"

    # --- Leaves: where clumps of them are, and how big each clump is.
    mid = P[T[M == leafy]].mean(1)
    # Nobody wants leaves in their face, so the lowest boughs are bare.
    mid = mid[mid[:, 2] - foot[2] > high * 0.3]; some = mid[rng.choice(len(mid), min(len(mid), 40000), replace=False)]
    clumps = []
    for n in cards:
        at, which = kmeans2(some, n, iter=12, minit='points', seed=3)
        size = np.array([np.sqrt(((some[which == k] - at[k]) ** 2).sum(1).mean()) if (which == k).sum() > 3 else 0 for k in range(n)])
        clumps.append((at[size > 0], size[size > 0]))

    # --- Pictures of twigs, seen from the side as they hang, with the leaves at the back a little darker.
    scene = bpy.context.scene; scene.render.engine = 'CYCLES'; scene.cycles.samples = 12; scene.cycles.transparent_max_bounces = 64; scene.cycles.use_denoising = False
    scene.render.film_transparent = True; scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x = scene.render.resolution_y = CELL - PAD * 2
    at, size = clumps[0]; typical = np.median(size); reach = typical * 1.75 * show
    counts = np.array([(np.linalg.norm(some - a, axis=1) < reach * 0.8).sum() for a in at])
    picks = at[np.argsort(-counts)[np.linspace(len(at) * 0.15, len(at) * 0.6, TWIGS).astype(int)]]
    whole = P[T].mean(1); tree.hide_render = True
    glow = []
    for n in names:
        m = bpy.data.materials.new('glow ' + n); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        img = nt.nodes.new('ShaderNodeTexImage'); img.image = bpy.data.images.load(picture(n)); e = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
        cam = nt.nodes.new('ShaderNodeCameraData'); r = nt.nodes.new('ShaderNodeMapRange'); mix = nt.nodes.new('ShaderNodeVectorMath'); mix.operation = 'SCALE'
        r.inputs['From Min'].default_value = reach * 1.6; r.inputs['From Max'].default_value = reach * 2.45; r.inputs['To Min'].default_value = 1.05; r.inputs['To Max'].default_value = 0.38
        nt.links.new(cam.outputs['View Z Depth'], r.inputs['Value']); nt.links.new(img.outputs['Color'], mix.inputs[0]); nt.links.new(r.outputs[0], mix.inputs['Scale']); nt.links.new(mix.outputs[0], e.inputs['Color'])
        # Leaflets are painted on black, which has to be see-through.
        bright = nt.nodes.new('ShaderNodeRGBToBW'); cut = nt.nodes.new('ShaderNodeMath'); cut.operation = 'GREATER_THAN'; cut.inputs[1].default_value = 0.012 if 'leaves' in n else -1
        clear = nt.nodes.new('ShaderNodeBsdfTransparent'); pick = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(img.outputs['Color'], bright.inputs[0]); nt.links.new(bright.outputs[0], cut.inputs[0]); nt.links.new(cut.outputs[0], pick.inputs[0]); nt.links.new(clear.outputs[0], pick.inputs[1]); nt.links.new(e.outputs[0], pick.inputs[2]); nt.links.new(pick.outputs[0], out.inputs['Surface'])
        glow.append(m)
    eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye')); scene.collection.objects.link(eye); scene.camera = eye
    eye.data.type = 'ORTHO'; eye.data.ortho_scale = reach * 2
    for k, c in enumerate(picks):
        # A clump with a ragged edge, so cards never end in a circle.
        d = whole - c; far = np.linalg.norm(d, axis=1); wave = 1 + 0.12 * np.sin(np.arctan2(d[:, 2], d[:, 0]) * 5 + k)
        near = np.where((np.linalg.norm(d[:, [0, 2]], axis=1) < reach * 0.88 * wave) & (np.abs(d[:, 1]) < reach * 0.45))[0]; used, idx = np.unique(T[near], return_inverse=True)
        g = bpy.data.meshes.new('twig'); g.from_pydata(P[used].tolist(), [], idx.reshape(-1, 3).tolist()); u = g.uv_layers.new(); u.data.foreach_set('uv', UV[L[near]].ravel())
        for m in glow: g.materials.append(m)
        g.polygons.foreach_set('material_index', M[near]); o = bpy.data.objects.new('twig', g); scene.collection.objects.link(o)
        eye.location = Vector(c) + Vector((0, -reach * 2, 0)); eye.rotation_euler = (np.pi / 2, 0, 0)
        scene.render.filepath = f'{work}/{name}-{k}.png'; bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(o)

    # --- Wood: whatever is thick or long enough to notice.
    keep = np.where(M != leafy)[0]
    # Edges of the pictures split a bough into pieces, so points in the same place count as one.
    _, same = np.unique(np.round(P / (high * 1e-4)).astype('i8'), axis=0, return_inverse=True); same = same.ravel()
    t = same[T[keep]]; n = same.max() + 1
    _, part = connected_components(coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (n, n)), directed=False)
    mine = part[t[:, 0]]; area = np.linalg.norm(np.cross(P[T[keep][:, 1]] - P[T[keep][:, 0]], P[T[keep][:, 2]] - P[T[keep][:, 0]]), axis=1) / 2
    big = np.bincount(mine, area); order = np.argsort(-big)
    print(' ', (big > 0).sum(), 'pieces of wood; share of the largest', (np.cumsum(big[order]) / big.sum())[[0, 5, 20, 60, 200] if len(order) > 200 else [0]].round(2), flush=True)
    rows = []
    for lod, most in enumerate(wood):
        chosen = np.isin(mine, order[:140 if lod == 0 else 24]); f = keep[chosen]; used, idx = np.unique(T[f], return_inverse=True)
        g = bpy.data.meshes.new('wood'); g.from_pydata(P[used].tolist(), [], idx.reshape(-1, 3).tolist())
        o = bpy.data.objects.new('wood', g); scene.collection.objects.link(o)
        weld = o.modifiers.new('weld', 'WELD'); weld.merge_threshold = high * 2e-4
        thin = o.modifiers.new('thin', 'DECIMATE'); thin.ratio = min(1, most / len(f)); thin.use_collapse_triangulate = True
        # Thin twigs crossing each other can't be thinned out until they are joined.
        while len((e := o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()).polygons) > most * 1.3: weld.merge_threshold *= 2
        e.shade_smooth(); e.calc_loop_triangles()
        rows.append((np.array([v.co[:] for v in e.vertices]), np.array([v.normal[:] for v in e.vertices]), np.array([t.vertices[:] for t in e.loop_triangles])))
        print('  wood', lod, len(f), '->', len(rows[-1][2]), flush=True)
        bpy.data.objects.remove(o)
    np.save(f'{work}/{name}.npy', np.array({'clumps': clumps, 'wood': rows, 'high': high, 'foot': foot, 'reach': reach, 'typical': typical}, dtype=object), allow_pickle=True)

def make(work):
    import subprocess, numpy as np
    from PIL import Image
    jobs = [subprocess.Popen([sys.executable, __file__, 'one', work, n]) for n in TREES if not os.path.exists(f'{work}/{n}.npy')]
    assert not any(j.wait() for j in jobs)
    sheet, slots = Image.new('RGBA', (ACROSS * CELL, DOWN * CELL)), 0
    def lay(img):
        nonlocal slots
        k = slots; slots += 1; assert k < ACROSS * DOWN, 'The sheet is full'
        a = np.asarray(img.convert('RGBA').resize((CELL - PAD * 2,) * 2, Image.LANCZOS)).copy()
        # Round the edge of a leaf the background would show as a rim, so spread the leaves' own colour under it.
        solid = a[..., 3] > 128; mean = a[solid][:, :3].mean(0); a[~solid, :3] = mean
        a = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0))); a[a[..., 3] == 0, :3] = mean
        sheet.paste(Image.fromarray(a), (k % ACROSS * CELL, k // ACROSS * CELL)); return k
    spot = lambda k, u, v: ((k % ACROSS + (PAD + u * (CELL - PAD * 2)) / CELL) / ACROSS, (k // ACROSS + (PAD + (1 - v) * (CELL - PAD * 2)) / CELL) / DOWN)
    items, blob = {}, bytearray()
    for name in TREES:
        d = np.load(f'{work}/{name}.npy', allow_pickle=True).item(); high, foot = d['high'], d['foot']
        twigs = [lay(Image.open(f'{work}/{name}-{k}.png')) for k in range(TWIGS)]
        for lod, ((at, size), wood) in enumerate(zip(d['clumps'], d['wood'])):
            rng = np.random.default_rng(11); (p, n, t) = wood
            P, N, U, C, I = list((p - foot) / high), list(n), [(0, 0)] * len(p), [255] * len(p), t.ravel().tolist()
            heart = at.mean(0); wide = np.abs(at - heart).max(0)
            for c, s in zip(at, size):
                # How deep inside the crown: less light gets there.
                deep = np.linalg.norm((c - heart) / wide); shade = np.clip(0.3 + 0.55 * deep + 0.25 * (c[2] - heart[2]) / wide[2], 0.25, 1)
                half = min(s, d['typical'] * (1.5 if lod == 0 else 3)) * 2.2; turn = rng.uniform(0, np.pi); k = twigs[rng.integers(TWIGS)]; flip = rng.random() < 0.5
                for cross in range(2):
                    a = turn + cross * np.pi / 2 + rng.uniform(-0.3, 0.3); lean = rng.uniform(-0.45, 0.45); right = np.array([np.cos(a), np.sin(a), 0]); up = np.array([-np.sin(a) * np.sin(lean), np.cos(a) * np.sin(lean), np.cos(lean)]); first = len(P)
                    for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                        p = c + right * x * half + up * y * half; n = (p - heart) / wide + [0, 0, 0.35]; n /= np.linalg.norm(n)
                        P.append((p - foot) / high); N.append(n); U.append(spot(k, (x * (-1 if flip else 1) + 1) / 2, (y + 1) / 2)); C.append(int(shade * 254) // 2)
                    I += [first, first + 1, first + 2, first, first + 2, first + 3]
            P, N = np.array(P), np.array(N); P, N = P[:, [0, 2, 1]] * [1, 1, -1], N[:, [0, 2, 1]] * [1, 1, -1]
            assert len(P) < 65536 and np.abs(P).max() < 32767 * STEP
            # The fourth number of a normal says what it is: 127 is wood, and leaves carry their shade.
            tag = np.array(C); tag = np.where(tag == 255, 127, np.minimum(tag, 126))
            items[f'{name}-{lod}'] = {'count': len(P), 'corners': len(I), 'from': len(blob)}
            blob += np.round(P / STEP).astype('<i2').tobytes() + np.round(np.array(U) * 65535).astype('<u2').tobytes() + np.array(I, '<u2').tobytes(); blob += b'\0' * (-len(blob) % 4)
            blob += np.c_[np.round(N * 127), tag].astype('i1').tobytes()
            print(name, lod, len(I) // 3, 'triangles', P.min(0).round(2), P.max(0).round(2), flush=True)
    d = f'{HERE}/public/fine'
    json.dump({'items': items, 'data': base64.b64encode(blob).decode()}, open(f'{d}/trees.json', 'w'), separators=(',', ':'))
    sheet.save(f'{d}/trees.webp', quality=80, method=6)
    Image.open(f'{work}/jacaranda_tree/textures/jacaranda_tree_trunk_diff_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{d}/bark.webp', quality=80, method=6)
    print(slots, 'pictures', os.path.getsize(f'{d}/trees.webp') // 1024, 'KB and', len(blob) // 1024, 'KB')

if __name__ == '__main__': {'fetch': fetch, 'make': make, 'one': make_one}[sys.argv[1]](*sys.argv[2:])

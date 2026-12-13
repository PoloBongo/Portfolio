import os
import numpy as np
from PIL import Image

D = os.environ.get('WHEEL_OUT_DIR', 'wheel_out')
OUT = os.path.join(D, 'baked')
os.makedirs(OUT, exist_ok=True)


def load(name, size):
    im = Image.open(os.path.join(D, name + '.png')).convert('RGBA')
    im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0


def to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * (c ** (1 / 2.4)) - 0.055)


def save(arr, name, quality=80, rgba=False):
    a = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a, 'RGBA' if rgba else 'RGB')
    p = os.path.join(OUT, name)
    im.save(p + '.png')
    im.save(p + '.webp', quality=quality, method=6)
    print('BAKED', name, os.path.getsize(p + '.webp'))


def tint(msk, red, green, blue):
    # poids des trois masques (R, V, B) ; ce qui n'est dans aucun masque reste neutre
    w = msk[..., :3]
    rest = np.clip(1 - w.sum(axis=2, keepdims=True), 0, 1)
    return w[..., 0:1] * red + w[..., 1:2] * green + w[..., 2:3] * blue + rest


GRAY = np.array([0.182292] * 3, dtype=np.float32)
WHITE = np.array([1, 1, 1], dtype=np.float32)
ORANGE = np.array([0.401042, 0.230786, 0.0], dtype=np.float32)
EMIT = np.array([0.661458, 0.530945, 0.251159], dtype=np.float32)

# ---- platelage de la structure et du portique (« trim »), 1024 px
S = 1024
bc = to_lin(load('T_FairyWheelTrim01_BC', S)[..., :3])
msk = load('T_FairyWheelTrim01_MSK', S)
alb = bc * tint(msk, GRAY, WHITE, ORANGE)
save(to_srgb(alb), 'trim_albedo', 82)
orm = load('T_FairyWheelTrim01_ORM', S)[..., :3]   # AO, rugosité, métal : même ordre que glTF
save(orm, 'trim_orm', 76)
e = load('T_FairyWheelTrim01_E', S)[..., :3]
emi = to_lin(e) * EMIT
m = max(emi.max(), 1e-6)
save(to_srgb(emi / m), 'trim_emissive', 70)
print('trim emissive norm', float(m))

# ---- planche des cabines, de l'étoile et des pièces de la roue (« cabin »), 512 px
S = 512
bc = to_lin(load('T_FairyCabin01_BC', S)[..., :3])
msk = load('T_FairyCabin01_MSK', S)
# version A (étoile, pièces de la roue) : peinture grise par défaut
save(to_srgb(bc * tint(msk, GRAY, WHITE, ORANGE)), 'cabin_albedo', 82)
# version B (cabines instanciées) : la zone peinte (masque rouge) reste neutre et part en alpha, la couleur vient de l'instance
neutral = bc * tint(msk, WHITE, WHITE, ORANGE)
rgba = np.concatenate([to_srgb(neutral), msk[..., 0:1]], axis=2)
save(rgba, 'cabin_albedo_tint', 82, rgba=True)
orm = load('T_FairyCabin01_ORM', S)[..., :3]
save(orm, 'cabin_orm', 76)
e = load('T_FairyCabin01_E', S)[..., :3]
emi = to_lin(e) * EMIT
m = max(emi.max(), 1e-6)
save(to_srgb(emi / m), 'cabin_emissive', 70)
print('cabin emissive norm', float(m))

"""Bake the original Startrail art through sprite-gen's atlas and Breathe tools."""
import json
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image
from sprite_gen.compose import compose_atlas
from sprite_gen.effects.breathe import phase_frame, resolve_anatomy
from sprite_gen.frames import unpack_atlas

ASSETS = Path(__file__).resolve().parents[1] / "apps/web/src/assets/startrail"
CELL = 128
COLUMNS = 16
IDLE_FPS = 7
IDLE_FRAMES = 10
SPRITE_GEN_COMMIT = "7cef2bf356665e320855a95bbef12836202623c1"
GROUPS = {
    "explorers": {
        "crew": (0,), "solori-locomotion": (), "solori-vertical": (0, 1), "solori-diagonal": (0, 1),
        "solori-armed": (), "kommi-crew": tuple(range(5)), "kommi-armed": (),
        "observatory-resident": (0,),
    },
    "enemies": {
        "outpost-enemies": tuple(range(4)), "enemy-directions": (), "monsters-diagonal": tuple(range(4)),
        "monsters-vertical": tuple(range(4)), "outpost-fallen": (), "swarm": (0, 1, 2),
    },
}


def read_rows(name, folder):
    source = ASSETS / f"{name}.png"
    with Image.open(source) as image:
        columns, rows = (n // CELL for n in image.size)
        if image.size != (columns * CELL, rows * CELL):
            raise ValueError(f"Invalid cell grid for {source}")
    run = folder / name
    if unpack_atlas.run(atlas=source, grid=(columns, rows), out_dir=run):
        raise RuntimeError(f"sprite-gen could not unpack {source}")
    if compose_atlas.run(run_dir=run):
        raise RuntimeError(f"sprite-gen could not compose {source}")
    manifest = json.loads((run / "manifest.json").read_text(encoding="utf-8"))
    with Image.open(run / manifest["game_input"]) as atlas:
        for row in manifest["frame_layout"]["rows"].values():
            yield [
                atlas.crop((rect["x"], rect["y"], rect["x"] + rect["w"], rect["y"] + rect["h"]))
                for rect in row
            ]


def idle_cycle(base, name):
    depth = 0.05 if name == "swarm" else 0.038
    config = {"depth": depth, "depth_x": depth, "lag": 0}
    anatomy = resolve_anatomy(base, config)
    return [phase_frame(base, config, i / IDLE_FRAMES, anatomy) for i in range(IDLE_FRAMES)]


def pack(folder, name, sources, manifest):
    pictures = []
    by_pixels = {}

    def frame(image):
        alpha = image.getchannel("A").point(lambda a: 255 if a >= 128 else 0)
        box = alpha.getbbox()
        if not box:
            raise ValueError(f"Empty {name} frame")
        rgba = image.tobytes()
        index = by_pixels.get(rgba)
        if index is None:
            index = len(pictures)
            by_pixels[rgba] = index
            pictures.append(image)
        return [index // COLUMNS, index % COLUMNS, box[2] - box[0], box[3] - box[1]]

    for source, animated_rows in sources.items():
        rows = list(read_rows(source, folder))
        entry = {"atlas": name, "rows": [[frame(image) for image in row] for row in rows]}
        if animated_rows:
            indices = list(animated_rows)
            if source == "crew":
                indices.extend((1, 2))
            entry["idle"] = {index: [frame(image) for image in idle_cycle(rows[index][0], source)] for index in indices}
        manifest["sources"][source] = entry
    atlas = Image.new("RGBA", (CELL * COLUMNS, CELL * ((len(pictures) + COLUMNS - 1) // COLUMNS)))
    if max(atlas.size) > 2048:
        raise ValueError(f"{name} atlas exceeds 2048 texels")
    for index, image in enumerate(pictures):
        atlas.paste(image, (index % COLUMNS * CELL, index // COLUMNS * CELL))
    atlas.save(folder / f"sprite-gen-{name}.webp", lossless=True, method=6, exact=True)
    print(f"{name}: {len(pictures)} unique frames, {atlas.width}x{atlas.height}")


def main():
    if version("sprite-gen") != "4.4.0":
        raise SystemExit("Install the pinned sprite-gen version documented in docs/startrail-crew.md.")
    manifest = {"spriteGenCommit": SPRITE_GEN_COMMIT, "idleFps": IDLE_FPS, "sources": {}}
    with TemporaryDirectory(prefix="noriverse-sprite-gen-") as directory:
        folder = Path(directory)
        for name, sources in GROUPS.items():
            pack(folder, name, sources, manifest)
        for name in GROUPS:
            filename = f"sprite-gen-{name}.webp"
            (ASSETS / filename).write_bytes((folder / filename).read_bytes())
        (ASSETS / "sprite-gen-actors.json").write_text(
            json.dumps(manifest, separators=(",", ":")) + "\n", encoding="utf-8"
        )


if __name__ == "__main__":
    main()

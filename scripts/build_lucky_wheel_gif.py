from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageOps


RESAMPLING = getattr(Image, "Resampling", Image)
PALETTE_ADAPTIVE = getattr(getattr(Image, "Palette", Image), "ADAPTIVE")


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "assets" / "lucky_wheel"
DISC_SOURCE = OUTPUT_DIR / "wheel_disc.png"
BACKGROUND_SOURCE = OUTPUT_DIR / "wheel_cabinet.png"
GIF_OUTPUTS = {
    "car": OUTPUT_DIR / "lucky_wheel_car.gif",
    "gold": OUTPUT_DIR / "lucky_wheel_gold.gif",
    "diamond": OUTPUT_DIR / "lucky_wheel_diamond.gif",
    "blank": OUTPUT_DIR / "lucky_wheel_blank.gif",
}

CANVAS_SIZE = 512
DISC_SIZE = 404
FRAME_COUNT = 36
STOP_TURNS = {
    # The source wheel has a car centered beneath the pointer. The other
    # offsets rotate a matching wedge into the fixed top pointer.
    "car": 5.0,
    "blank": 5.0 + 1 / 12,
    "diamond": 5.0 + 10 / 12,
    "gold": 5.0 + 11 / 12,
}


def draw_frame(
    frame_index: int,
    disc: Image.Image,
    background: Image.Image,
    total_turns: float,
) -> Image.Image:
    progress = frame_index / (FRAME_COUNT - 1)
    eased = 1 - (1 - progress) ** 3
    angle = -(total_turns * 360 * eased)
    wheel = disc.rotate(angle, resample=RESAMPLING.BICUBIC, expand=False)

    frame = background.copy()
    draw = ImageDraw.Draw(frame, "RGBA")
    center = (CANVAS_SIZE // 2, CANVAS_SIZE // 2 + 13)

    # Neon cabinet rings and chasing bulbs.
    for width, color, radius in [
        (18, (46, 16, 80, 255), 227),
        (8, (246, 41, 201, 255), 218),
        (3, (57, 241, 255, 255), 211),
    ]:
        draw.ellipse(
            (
                center[0] - radius,
                center[1] - radius,
                center[0] + radius,
                center[1] + radius,
            ),
            outline=color,
            width=width,
        )

    bulb_radius = 233
    for index in range(32):
        theta = math.radians(index * 360 / 32 - 90)
        x = center[0] + math.cos(theta) * bulb_radius
        y = center[1] + math.sin(theta) * bulb_radius
        hot = (index - frame_index * 2) % 8 in (0, 1)
        if hot:
            draw.ellipse((x - 9, y - 9, x + 9, y + 9), fill=(255, 39, 200, 68))
        color = (130, 251, 255, 255) if hot else (89, 32, 133, 255)
        draw.ellipse((x - 4, y - 4, x + 4, y + 4), fill=color)

    position = (
        center[0] - DISC_SIZE // 2,
        center[1] - DISC_SIZE // 2,
    )
    frame.alpha_composite(wheel, position)

    # A fixed pointer makes the rotation easy to read.
    pointer_jiggle = int(math.sin(math.radians(angle * 1.1)) * (5 * (1 - progress)))
    pointer_x = center[0] + pointer_jiggle
    draw.polygon(
        [
            (pointer_x - 25, 17),
            (pointer_x + 25, 17),
            (pointer_x, 71),
        ],
        fill=(31, 18, 58, 255),
        outline=(135, 245, 255, 255),
    )
    draw.polygon(
        [
            (pointer_x - 15, 23),
            (pointer_x + 15, 23),
            (pointer_x, 60),
        ],
        fill=(241, 44, 176, 255),
    )

    # The last few frames flash to sell the final stop.
    if frame_index >= FRAME_COUNT - 4:
        flash = (frame_index - (FRAME_COUNT - 4) + 1) / 4
        overlay = Image.new("RGBA", frame.size, (181, 81, 255, int(27 * flash)))
        frame = Image.alpha_composite(frame, overlay)
        frame = ImageEnhance.Contrast(frame).enhance(1.0 + 0.08 * flash)

    return frame.convert("P", palette=PALETTE_ADAPTIVE, colors=192)


def main() -> None:
    with Image.open(DISC_SOURCE) as source:
        disc = source.convert("RGBA").resize((DISC_SIZE, DISC_SIZE), RESAMPLING.LANCZOS)
    with Image.open(BACKGROUND_SOURCE) as source:
        background = ImageOps.fit(source.convert("RGBA"), (CANVAS_SIZE, CANVAS_SIZE), RESAMPLING.LANCZOS)
    durations = (
        [55] * 18
        + [70] * 6
        + [95] * 4
        + [130, 170, 220, 300, 420, 650, 900, 1100]
    )
    for result, output in GIF_OUTPUTS.items():
        frames = [
            draw_frame(index, disc, background, STOP_TURNS[result])
            for index in range(FRAME_COUNT)
        ]
        frames[0].save(
            output,
            save_all=True,
            append_images=frames[1:],
            duration=durations,
            loop=0,
            optimize=True,
            disposal=2,
        )
        print(f"Wrote {output} ({output.stat().st_size / 1024 / 1024:.2f} MiB)")


if __name__ == "__main__":
    main()

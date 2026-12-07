import argparse
import json
from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageDraw, ImageOps
from ultralytics import YOLO


def sample_images(folder, limit):
    images = sorted(folder.glob('*.jpg'))
    if limit is None or len(images) <= limit:
        return images
    return [images[i * (len(images) - 1) // (limit - 1)] for i in range(limit)]


def detect_bottle(model, bottle_class, image):
    width, height = image.size
    left, top, right, bottom = int(width*.13), int(height*.10), int(width*.91), int(height*.97)
    crop = image.crop((left, top, right, bottom))
    w, h = crop.size
    views = [crop, crop.transpose(Image.Transpose.ROTATE_90), crop.transpose(Image.Transpose.ROTATE_270),
             crop.transpose(Image.Transpose.ROTATE_180)]
    results = model.predict(views, classes=[bottle_class], conf=.10, imgsz=960, device='cpu', verbose=False)
    candidates = []
    for rotation, result in enumerate(results):
        for (x1, y1, x2, y2), score in zip(result.boxes.xyxy.tolist(), result.boxes.conf.tolist()):
            coords = [(x1,y1,x2,y2), (w-y2,x1,w-y1,x2), (y1,h-x2,y2,h-x1), (w-x2,h-y2,w-x1,h-y1)][rotation]
            bbox = [coords[0]+left, coords[1]+top, coords[2]+left, coords[3]+top]
            candidates.append((score, bbox))
    if not candidates:
        return [], None
    score, bbox = max(candidates, key=lambda candidate: candidate[0])
    return [bbox], score


def main():
    parser = argparse.ArgumentParser(description='Draft Label Studio boxes from single-bottle photos')
    parser.add_argument('dataset', type=Path)
    parser.add_argument('weights', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--pilot', action='store_true', help='Sample five images per bottle group and three backgrounds')
    args = parser.parse_args()
    sources = [
        (path, group.relative_to(args.dataset).parts[1])
        for group in sorted(args.dataset.glob('train/*/*'))
        if group.is_dir() and group.parent.name in {'crystal', 'singha'}
        for path in sample_images(group, 5 if args.pilot else None)
    ]
    if args.pilot:
        sources.extend((path, None) for path in sample_images(args.dataset / 'negative', 3))
    if not sources:
        parser.error('No source images found')

    args.output.mkdir(parents=True, exist_ok=True)
    model = YOLO(str(args.weights))
    bottle = next(key for key, name in model.names.items() if name == 'bottle')
    rows = []
    preview = Image.new('RGB', (1000, ((len(sources) + 3) // 4) * 170), 'white') if args.pilot else None
    for index, (path, label) in enumerate(sources):
        with Image.open(path) as opened:
            image = ImageOps.exif_transpose(opened).convert('RGB')
        boxes, score = detect_bottle(model, bottle, image)
        width, height = image.size
        row = {'source': path.relative_to(args.dataset).as_posix(), 'candidates': len(boxes)}
        if label and len(boxes) == 1:
            x1, y1, x2, y2 = boxes[0]
            row['score'] = score
            row['result'] = [{
                'id': uuid4().hex[:12], 'type': 'rectanglelabels', 'from_name': 'label', 'to_name': 'image',
                'original_width': width, 'original_height': height, 'image_rotation': 0,
                'value': {'x': 100*x1/width, 'y': 100*y1/height, 'width': 100*(x2-x1)/width,
                          'height': 100*(y2-y1)/height, 'rotation': 0, 'rectanglelabels': [label]},
            }]
        if preview is not None:
            draw = ImageDraw.Draw(image)
            for box in boxes:
                draw.rectangle(box, outline='#ff3b30' if not label else '#60ff39', width=6)
            image.thumbnail((248, 145))
            left, top = index % 4 * 250, index // 4 * 170
            preview.paste(image, (left, top))
            group = '/'.join(path.relative_to(args.dataset).parts[:-1])
            ImageDraw.Draw(preview).text((left+3, top+146), f'{index+1}. {group} [{len(boxes)}]', fill='black')
        rows.append(row)

    (args.output / ('pilot.json' if args.pilot else 'drafts.json')).write_text(json.dumps(rows, indent=2), encoding='utf-8')
    if preview is not None:
        preview.save(args.output / 'pilot-preview.jpg', quality=92)
    print(f'{len(rows)} images checked, {sum("result" in row for row in rows)} draft boxes')


if __name__ == '__main__':
    main()

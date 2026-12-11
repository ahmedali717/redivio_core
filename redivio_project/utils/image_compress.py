from io import BytesIO
import os
from django.core.files.base import ContentFile


def compress_uploaded_image(image_field, max_size=(1200, 1200), quality=82):
    """
    Compress and optimize an uploaded Django ImageField using Pillow (PIL):
    - Fixes EXIF rotation from phone cameras (exif_transpose)
    - Resizes oversized images to fit within max_size while preserving aspect ratio
    - Converts to RGB and saves as optimized JPEG (or PNG if transparency is needed)
    Safe no-op if Pillow is unavailable or the file is already saved on disk.
    """
    if not image_field:
        return
    # Only compress newly uploaded in-memory/temporary files, not existing stored paths
    if getattr(image_field, '_committed', True):
        return
    try:
        from PIL import Image, ImageOps
    except ImportError:
        return

    try:
        image_field.seek(0)
        img = Image.open(image_field)
        img = ImageOps.exif_transpose(img)

        has_alpha = img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info)
        img.thumbnail(max_size, Image.Resampling.LANCZOS if hasattr(Image, 'Resampling') else Image.ANTIALIAS)

        buffer = BytesIO()
        base_name, _ = os.path.splitext(os.path.basename(image_field.name or 'upload.jpg'))
        if has_alpha:
            if img.mode != 'RGBA':
                img = img.convert('RGBA')
            img.save(buffer, format='PNG', optimize=True)
            new_name = f"{base_name}.png"
        else:
            if img.mode != 'RGB':
                img = img.convert('RGB')
            img.save(buffer, format='JPEG', quality=quality, optimize=True, progressive=True)
            new_name = f"{base_name}.jpg"

        buffer.seek(0)
        image_field.save(new_name, ContentFile(buffer.read()), save=False)
    except Exception:
        # Never block a save if an exotic format cannot be re-encoded
        pass

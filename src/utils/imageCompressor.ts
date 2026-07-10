/**
 * Compresses an image file by resizing it to a maximum dimension and reducing JPEG quality.
 * Returns a Promise that resolves to a Base64 data URL (image/jpeg).
 */
export function compressImage(file: File, maxDimension: number = 800, quality: number = 0.7): Promise<string> {
  return new Promise((resolve, reject) => {
    // Check if file is actually an image
    if (!file.type.startsWith('image/')) {
      reject(new Error('Selected file is not an image'));
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Calculate new dimensions preserving aspect ratio
        if (width > height) {
          if (width > maxDimension) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          }
        } else {
          if (height > maxDimension) {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not get canvas context'));
          return;
        }

        // Draw image on canvas
        ctx.drawImage(img, 0, 0, width, height);

        // Convert to base64 jpeg with specified quality
        try {
          const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
          resolve(compressedBase64);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = (err) => {
        reject(new Error('Error loading image object: ' + (err instanceof Error ? err.message : String(err))));
      };
      if (event.target?.result) {
        img.src = event.target.result as string;
      } else {
        reject(new Error('FileReader result is null'));
      }
    };
    reader.onerror = (err) => {
      reject(new Error('FileReader error: ' + (err instanceof Error ? err.message : String(err))));
    };
    reader.readAsDataURL(file);
  });
}

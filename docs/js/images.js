// כיווץ תמונות: JPEG קטן במקום PNG כבד. PNG נשמר רק כשיש בו שקיפות
const MAX_SIDE = 900;

export function encode(canvas, type) {
  if (type === 'image/png') {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return canvas.toDataURL('image/png');
  }
  return canvas.toDataURL('image/jpeg', 0.86);
}

export function toCanvas(img) {
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// תמונה שמורה וכבדה (מגרסה קודמת) -> גרסה קטנה. תמונה קטנה נשארת כמו שהיא
export async function shrink(dataUrl) {
  if (dataUrl.length < 350000) return dataUrl;
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const small = encode(toCanvas(img), dataUrl.slice(5, dataUrl.indexOf(';')));
  return small.length < dataUrl.length ? small : dataUrl;
}

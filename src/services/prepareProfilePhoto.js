// Local preview/normalization only. Persistence is handled by profilePhoto.js.
export async function prepareProfilePhoto(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image.')
  if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('Choose an image smaller than 5 MB.')
  let image
  try { image = await createImageBitmap(file) } catch { throw new Error('This image could not be opened. Choose another picture.') }
  try {
    if (!image.width || !image.height || image.width * image.height > 25000000) throw new Error('Choose an image smaller than 25 megapixels.')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your browser could not prepare this picture. Try another browser.')
    context.fillStyle = '#fffaf6'
    context.fillRect(0, 0, 256, 256)
    const side = Math.min(image.width, image.height)
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256)
    for (const quality of [0.85, 0.7, 0.5]) {
      const value = canvas.toDataURL('image/jpeg', quality)
      if (value.length <= 90000) return value
    }
    throw new Error('This picture is too detailed. Choose a simpler image.')
  } finally { image.close() }
}

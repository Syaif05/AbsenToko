const maxSourceBytes = 12 * 1024 * 1024
const maxBannerBytes = 768_000

export async function prepareLoginImage(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > maxSourceBytes) {
    throw new Error('Pilih gambar JPG, PNG, atau WebP hingga 12 MB.')
  }

  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode().catch(() => { throw new Error('Gambar tidak bisa dibuka. Pilih gambar lain.') })
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('Browser ini belum bisa memproses gambar.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.86, 0.7, 0.5]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (blob?.type === 'image/jpeg' && blob.size <= maxBannerBytes) return blob
    }
    throw new Error('Gambar masih terlalu besar. Coba gambar dengan resolusi lebih kecil.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

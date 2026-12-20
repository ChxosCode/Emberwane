export function downloadBlob(filename: string, file: Blob) {
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(file)
  try {
    link.click()
  } finally {
    // Leave time for the browser to start reading the Blob after the click.
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
  }
}

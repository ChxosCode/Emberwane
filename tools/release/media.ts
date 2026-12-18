import { extname } from 'node:path'

const types: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain',
  '.woff2': 'font/woff2',
  '.csv': 'text/csv',
  '.bin': 'application/octet-stream',
}
export function mediaType(filename: string) {
  return types[extname(filename)] ?? 'application/octet-stream'
}

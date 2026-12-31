import { serveStudy } from '../serveStudy.ts'
import { lunarPlugin } from './plugin.ts'
await serveStudy('lunar', 5200, lunarPlugin())

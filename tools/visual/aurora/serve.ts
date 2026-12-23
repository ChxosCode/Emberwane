import { serveStudy } from '../serveStudy.ts'
import { auroraStudy } from './plugin.ts'
await serveStudy('aurora', 5195, auroraStudy(), true)

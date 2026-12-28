import { serveStudy } from '../serveStudy.ts'
import { cometStudy } from './plugin.ts'
await serveStudy('comets', 5197, cometStudy())

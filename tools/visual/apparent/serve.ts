import { serveStudy } from '../serveStudy.ts'
import { apparentPlugin } from './plugin.ts'

await serveStudy('apparent', 5199, apparentPlugin())

import { serve } from './server.ts'
const mount = process.argv[2] ?? '/'
const server = await serve(process.env.EMBER_DIST ?? 'dist', Number(process.argv[3] ?? 4193), mount)
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close())

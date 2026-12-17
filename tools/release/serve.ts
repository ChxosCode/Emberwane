import { serve } from './server.ts'
const server = await serve(process.env.EMBER_DIST ?? 'dist', 4193)
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close())

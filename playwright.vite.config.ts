import config from './vite.config.ts'

// A separate cache lets verification start its own IPv4 loopback process
// while the developer's Vite server is using the default cache on localhost.
export default { ...config, cacheDir: 'node_modules/.cache/emberwane-playwright' }

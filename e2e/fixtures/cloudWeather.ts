import { test } from '../../tools/release/browser'

// Exercise the same hardware path as the D.2.5 study on Apple silicon.
export function cloudBrowser() {
  test.use({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    launchOptions: {
      args: [
        '--enable-gpu',
        ...(process.platform === 'darwin'
          ? ['--use-gl=angle', '--use-angle=metal']
          : ['--enable-unsafe-swiftshader']),
      ],
    },
  })
}

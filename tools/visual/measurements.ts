import type { CaptureResult } from './run.ts'

// Flat, stable comparison data. Leave the environment and noisy wall-clock
// results in the manifest so repeated stills can be compared with diff.
export function summary(results: CaptureResult[]) {
  const header =
    'file,utcMs,width,height,azimuth,altitude,fov,terrain,quality,moonlight,blocked,x,y,roiWidth,roiHeight,meanLuma,clipped,white,maxDelta,pixels10,pixels50,white10,spanX,spanY,sha256,skySha256,appearanceVersion,glare,appearanceRevision,obstructionRevision,trainGlare'
  const rows = results.flatMap((r) =>
    r.images.map((f) => {
      const { region, meanLuma, clippedPixels, whitePixels, difference: d } = f.measurements
      return [
        f.file,
        f.utcMs,
        f.width,
        f.height,
        f.view.azimuth,
        f.view.altitude,
        f.view.fov,
        f.terrain,
        f.quality,
        f.moonlight,
        f.direction?.blocked,
        region.x,
        region.y,
        region.width,
        region.height,
        meanLuma.toFixed(6),
        clippedPixels,
        whitePixels,
        d?.maxDelta,
        d?.pixels10,
        d?.pixels50,
        d?.whitePixels,
        d?.bounds?.width,
        d?.bounds?.height,
        f.sha256,
        f.background?.sha256,
        r.settings.appearanceVersion,
        r.settings.lens.glare,
        f.appearanceRevision,
        f.obstructionRevision,
        r.settings.trainOptics.glare,
      ].join(',')
    }),
  )
  return [header, ...rows, ''].join('\n')
}

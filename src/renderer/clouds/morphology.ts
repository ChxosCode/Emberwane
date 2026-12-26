import { Vector3, Vector4 } from 'three'
import type { CloudFrame } from '../../simulation/clouds/field'
import { localShape } from '../../simulation/clouds/formation'
import { regionLimit } from '../../simulation/clouds/weather'

export function bindMorphology() {
  const uniforms = {
    shapeModel: { value: 0 },
    shapeLow: { value: new Vector4() },
    shapeEdge: { value: new Vector3() },
    shapeIce: { value: new Vector4() },
    shapeMotion: { value: new Vector3() },
    shapeOffset: { value: Array.from({ length: 4 }, () => new Vector3()) },
    shapeLocal: { value: Array.from({ length: regionLimit }, () => new Vector3()) },
    shapeCells: { value: new Vector4() },
    shapeRoll: { value: new Vector4() },
    shapeCycle: { value: new Vector3() },
  }
  function load(frame: CloudFrame) {
    const { shape: l } = frame.low,
      { shape: h } = frame.high
    if (!l || !h) return
    const low = l.cfg,
      high = h.cfg
    uniforms.shapeModel.value = l.model
    uniforms.shapeLow.value.set(low.development, low.clustering, low.variation, low.erosion)
    uniforms.shapeEdge.value.set(low.lifecycle, low.shear, l.fineScale)
    uniforms.shapeIce.value.set(high.length, high.curvature, high.definition, h.iceScale)
    uniforms.shapeMotion.value.set(high.shear, high.variation, high.lifecycle)
    uniforms.shapeCells.value.set(l.cells[0], l.cells[1], l.cellScale, 0)
    uniforms.shapeRoll.value.set(l.rollX, l.rollZ, l.leanX, l.leanZ)
    uniforms.shapeCycle.value.set(l.age, l.youth, h.age)
    let n = 0
    for (const [i, deck] of [frame.low, frame.high].entries()) {
      uniforms.shapeOffset.value[2 * i]!.fromArray(deck.shape!.body)
      uniforms.shapeOffset.value[2 * i + 1]!.fromArray(deck.shape!.detail)
      for (const region of deck.regions)
        uniforms.shapeLocal.value[n++]!.fromArray(localShape(region.seed))
    }
  }
  return { uniforms, load }
}

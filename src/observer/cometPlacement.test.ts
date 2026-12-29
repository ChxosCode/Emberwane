import { expect, it } from 'vitest'
import { cometPlacement } from './cometPlacement'

const portrait = {
  width: 390,
  height: 844,
  side: false,
  margin: 140,
  cardWidth: 330,
  cardHeight: 320,
}
it('keeps the rising plume clear even when there is more room above the head', () => {
  const anchor = { x: 141, y: 482 }
  const tail = [476, 466, 460, 441, 422, 380, 350].map((y) => ({ x: 185, y }))
  expect(cometPlacement({ ...portrait, anchor, tail })).toMatchObject({
    opposite: false,
    edge: 362,
  })
  expect(cometPlacement({ ...portrait, anchor, tail: [] }).opposite).toBe(true)
})

it('prefers the safe side over clear tail space when the head is at the bottom', () => {
  const anchor = { x: 140, y: 656 }
  const tail = [
    { x: 160, y: 250 },
    { x: 290, y: 225 },
  ]
  expect(cometPlacement({ ...portrait, anchor, tail }).opposite).toBe(true)
})

it('can dock on either side for a landscape fan with no visible nucleus', () => {
  const frame = {
    ...portrait,
    side: true,
    width: 1280,
    height: 800,
    margin: 36,
    anchor: { x: 640, y: 415 },
  }
  expect(cometPlacement({ ...frame, tail: [{ x: 240, y: 510 }] }).opposite).toBe(true)
  expect(cometPlacement({ ...frame, tail: [{ x: 1090, y: 300 }] }).opposite).toBe(false)
})

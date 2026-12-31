// Project from the disk's projected center towards a pointer, all in CSS
// pixels. Off-axis disks are ellipses. A centered focal*tan(radius) misses
// the outer limb. With no pointer, reserve the longest radius for labels.
export function projectedDiskRadius(
  angularRadius: number,
  focal: number,
  centerX: number,
  centerY: number,
  dx = 0,
  dy = 0,
) {
  // In the image plane the ray to the edge is c + t*u, where c points
  // to the center and u is the unit screen direction of the pointer.
  // Solve tan(radius) = |c × (c+t*u)| / (c · (c+t*u)) for t.
  const offset = Math.hypot(centerX, centerY)
  const length = Math.hypot(dx, dy)
  const along = length ? (centerX * dx + centerY * dy) / length : offset
  const square = focal * focal + offset * offset
  const tangent = Math.tan(angularRadius)
  const denominator = Math.sqrt(Math.max(0, square - along * along)) - tangent * along
  return denominator <= 0 ? Infinity : (square * tangent) / denominator
}

// The offline reader only switches among pre-drawn figures.
const plates = Array.from(document.querySelectorAll('.three figure'))
const bar = document.querySelector('#bar')
function compare() {
  const fov = Number(document.querySelector('input[name=field]:checked').value)
  for (const plate of plates) plate.hidden = Number(plate.dataset.field) !== fov
  const height = plates.find((plate) => !plate.hidden).querySelector('img').clientHeight
  bar.style.width =
    (height * Math.tan((2.5 * Math.PI) / 180)) / Math.tan((fov * Math.PI) / 360) + 'px'
}
for (const input of document.querySelectorAll('input[name=field]'))
  input.addEventListener('change', compare)
compare()
window.addEventListener('resize', compare)
const dialog = document.querySelector('dialog')
const large = document.querySelector('#large')
for (const button of document.querySelectorAll('.open')) {
  button.addEventListener('click', () => {
    const img = button.querySelector('img')
    const plate = button.closest('figure')
    large.src = img.src
    large.alt = img.alt
    dialog.querySelector('.locator')?.remove()
    const locator = button.querySelector('.locator')
    if (locator) large.after(locator.cloneNode(true))
    document.querySelector('#caption').textContent =
      plate.dataset.id +
      ' · ' +
      plate.dataset.field +
      '° · ' +
      plate.querySelector('time').textContent
    document.querySelector('#note').textContent = img.alt
    dialog.showModal()
  })
}

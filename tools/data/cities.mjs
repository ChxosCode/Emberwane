// Rebuild outside the client without a network request at startup. Supply
// cities5000.txt (from cities5000.zip) and admin1CodesASCII.txt from
// https://download.geonames.org/export/dump/ · GeoNames CC BY 4.0.
// node tools/data/cities.mjs /tmp/cities5000.txt /tmp/admin1CodesASCII.txt
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { searchKey } from '../../src/exploration/searchKey.ts'

const rows = (path) =>
  readFileSync(path, 'utf8')
    .trimEnd()
    .split(/\r?\n/)
    .map((row) => row.split('\t'))
const regions = new Map(rows(process.argv[3]).map(([code, name]) => [code, name]))
const areas = new Map(),
  zones = new Map()
const id = (map, name) => {
  if (!map.has(name)) map.set(name, map.size)
  return map.get(name)
}
const cities = []
for (const row of rows(process.argv[2]).sort((a, b) => Number(b[14]) - Number(a[14]))) {
  const [
    ,
    city,
    ascii,
    other,
    lat,
    lon,
    ,
    ,
    country,
    ,
    admin,
    ,
    ,
    ,
    population,
    height,
    dem,
    zone,
  ] = row
  if (!city || !zone || /DUPLICATE OF|https?:/i.test(city)) continue
  const area = country + '\t' + (regions.get(country + '.' + admin) ?? '')
  const elevation = Number(height || dem)
  const main = searchKey(city)
  const aliases = new Set([searchKey(ascii)])
  // Retain alternate scripts and common spellings without shipping the
  // entire multilingual gazetteer with every small town.
  if (+population >= 50000) {
    const names = other.split(',').filter((name) => name.length >= 3 && name.length <= 30)
    const native = names.find((name) => /^[^\p{Script=Latin}\d]/u.test(name))
    if (native) aliases.add(searchKey(native))
    if (+population >= 500000) for (const name of names) aliases.add(searchKey(name))
  }
  aliases.delete(main)
  aliases.delete('')
  const key = [main, ...aliases].join('|')
  if (
    !Number.isFinite(+lat + +lon + elevation) ||
    Math.abs(+lat) > 90 ||
    Math.abs(+lon) > 180 ||
    elevation > 10000
  )
    throw Error('Invalid data for ' + city)
  cities.push([
    key,
    city === main ? '' : city,
    id(areas, area),
    id(zones, zone),
    +lat,
    +lon,
    elevation < -500 ? 0 : elevation,
  ])
}
const data = JSON.stringify({ regions: [...areas.keys()], zones: [...zones.keys()], cities })
writeFileSync('src/assets/places.bin', gzipSync(data, { level: 9 }))
console.log(cities.length, 'locations in', areas.size, 'regions')

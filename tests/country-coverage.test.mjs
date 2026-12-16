import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {countryIndex,coverageAt,densityCells} from '../frontend/country-coverage.js'

const read = file => JSON.parse(readFileSync(new URL('../'+file,import.meta.url)))
const index = countryIndex(read('frontend/public/countries.geojson'))
const countryNames = map => Array.from(map.keys(),f=>f.properties.name).sort()
const times = Array.from({length:289},(_,i)=>10*i)
function layer(pressure,direction='forward') {
  const name = direction==='forward' ? pressure+'.forward' : pressure
  const run = read('contracts/fixtures/'+name+'.result.json')
  return {coverage:index(run),count:run.trajectories.length,pressure}
}

test('each visible pressure layer and simulation direction has its own land footprint',()=>{
  const amber=layer(850), cyan=layer(700)
  assert.deepEqual(countryNames(coverageAt([amber],times,288)),['Algeria','France'])
  assert.deepEqual(countryNames(coverageAt([amber,cyan],times,288)),['Algeria','Austria','France','Germany','Italy','Switzerland'])
  assert.deepEqual(countryNames(coverageAt([layer(850,'backward')],times,288)),['France','Germany','Spain'])
  assert.equal(coverageAt([],times,288).size,0)
})

test('seeking back restores exactly the earlier density cells without future visits',()=>{
  const layers=[layer(850),layer(700)]
  const cells=()=>[...coverageAt(layers,times,48)].map(([country,levels])=>
    [country.properties.name,levels.map(level=>[...densityCells(level,times,48)])])
  const before=cells()
  assert.equal(before.length,1)
  assert.ok(before[0][1][0].length>1)
  coverageAt(layers,times,288)
  assert.deepEqual(cells(),before)
})

test('small countries between samples are included and heat eases in over three simulated hours',()=>{
  const country={geometry:{type:'Polygon',coordinates:[[[1,0],[1,1],[2,1],[2,0],[1,0]]]}}
  const coverage=countryIndex({features:[country]})({trajectories:[{points:[
    {lon_deg:0,lat_deg:.5},{lon_deg:3,lat_deg:.5}
  ]}]})
  const at=n=>coverageAt([{coverage,count:1}],times,n).get(country)?.[0]
  assert.equal(at(0),undefined)
  assert.equal(at(1).fade,0)
  assert.equal(at(10).fade,.5)
  assert.equal(at(19).fade,1)
  assert.ok([...densityCells(at(19),times,19)][0].weight < [...densityCells(at(1),times,1)][0].weight)
})

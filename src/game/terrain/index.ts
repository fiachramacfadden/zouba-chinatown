// The terrain's public face: the few calls the rest of the game makes. See docs/terrain/README.md
// for every hook point and docs/terrain/DATA.md for the data behind the relief.
//
//   loadTerrain()            fetch the baked heightfield (public/data/terrain/chinatown_dtm.bin)
//   drapeWorld(scene, roots) set the finished flat-built city onto it and switch the relief on
//   heightAt / normalAt / slopeAt   bare ground (street level) for physics
//   liftAt                   ground to stand on: plot floor inside a building footprint, else ground
//   followTerrain            keep a flat-placed dynamic actor (traffic, cops) on the relief
//   updateFollowers          once a frame, after every system moved its actors
export { loadTerrain, heightAt, normalAt, slopeAt, terrainActive, terrainGrid, sampleGrid } from './heightfield';
export { drapeWorld, drapeLate, liftAt, markNoDrape } from './drape';
export { registerPlotRing, setPlotRoads, plotRings } from './plots';
export { followTerrain, unfollowTerrain, markOnTerrain, updateFollowers, groundTilt, followerCount } from './follow';
export { buildTerrainSteps } from './steps';

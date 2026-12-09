// Shader side of the atmosphere (installed by worldAO.installWorldAO when the switch is on, before any
// material compiles; with the switch off none of this is in any program).
//
// 1. Wet surfaces, per material response. Replaces worldAO's generic WET (which only darkened open, up-facing
//    ground by one factor). Water shows by orientation and exposure (the world height field says whether a
//    roof or an eave is overhead) and by the kind of surface, read from the material itself:
//      porous (rough dielectric: plaster, concrete, pavers, timber, fabric)  darkens strongly, glosses late
//      sealed (smooth dielectric: glazed tile, glass, polished stone)       hardly darkens, glosses at once
//      metal and clear-coated paint (cars, signs, poles)                     beads: a little darker and glossier
//    Up-facing open ground takes the full rain, walls a streaked share below exposed ledges (wind-driven rain
//    on the upper storeys), anything under the five-foot-way roof or an awning stays dry. Drying is patchy:
//    crowns and open spots dry first, the low and shaded ones last (state.ts gives the time constants).
//    Puddles fill the low spots as the puddle level rises and shrink again as it falls.
// 2. Ripples: rings from drops landing on standing water (and a fainter dimpling of the wet film), as an
//    analytic normal, on the engine's materials and the hero ground alike.
// 3. Air: the fog becomes Beer-Lambert extinction (1 - exp(-sigma d)), the way haze actually builds with
//    distance (exp2 fog left the first 300 m crisp and then shut in); index.ts sets sigma from the humidity,
//    the rain and the time of day.
//
// Cost: no new textures or samplers (it reads the world height field every lit material already binds).
// Low tier skips the ripples (atmoR.x).

interface Box {
  x0: number;
  z0: number;
  size: number;
  hmax: number;
}

export function atmoChunks(b: Box) {
  const uv = (p: string) => `( ( ${p} - vec2( ${b.x0.toFixed(1)}, ${b.z0.toFixed(1)} ) ) / ${b.size.toFixed(1)} )`;
  const pars = /* glsl */ `
#if defined( STANDARD )
uniform vec4 zbAtmoP;
uniform vec4 zbAtmoQ;
uniform vec4 zbAtmoR;
float zbAtPud = 0.0;
float zbAtW = 0.0;
// gradient of the rings of drops landing on water around p (metres), two offset layers of 0.24 m cells
vec2 zbRipple( vec2 p, float t ) {
  vec2 g = vec2( 0.0 );
  for ( int k = 0; k < 2; k++ ) {
    vec2 q = p * 4.2 + float( k ) * vec2( 0.43, 0.71 );
    vec2 c = floor( q );
    vec2 f = fract( q );
    float h = zbHash( c + float( k ) * 17.0 );
    float ph = fract( t * ( 0.9 + 0.5 * h ) + h * 7.0 );
    vec2 ctr = vec2( 0.3 ) + 0.4 * vec2( h, zbHash( c.yx + 3.1 ) );
    vec2 dv = f - ctr;
    float d = length( dv ) + 1e-4;
    float r = ph * 0.42;
    float x = ( d - r ) * 38.0;
    float env = exp( - x * x * 0.08 ) * ( 1.0 - ph ) * ( 1.0 - ph );
    g += ( dv / d ) * cos( x ) * env;
  }
  return g;
}
#endif
`;

  const wet = /* glsl */ `
#if defined( STANDARD ) && !defined( ZB_OWN_WET )
if ( zbAtmoQ.x + zbAtmoP.w + zbAtmoP.y > 0.004 ) {
  mat3 zbIw = transpose( mat3( viewMatrix ) );
  vec3 zbWp = cameraPosition + zbIw * ( - vViewPosition );
  vec3 zbWn = normalize( zbIw * cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
  // exposure: open sky overhead (for a wall, overhead of the air just in front of it)
  vec3 zbWq = zbWp + vec3( zbWn.x, 0.0, zbWn.z ) * 0.5;
  float zbRoof = texture2D( zbWao, ${uv('zbWq.xz')} ).r * ${b.hmax.toFixed(1)} - zbWp.y;
  float zbEx = 1.0 - smoothstep( 0.3, 1.0, zbRoof );
  float zbUp = smoothstep( 0.55, 0.9, zbWn.y );
  float zbSide = ( 1.0 - abs( zbWn.y ) ) * ( 1.0 - zbUp );
  // walls: wind-driven rain in vertical runs under ledges and sills
  vec2 zbWt = vec2( - zbWn.z, zbWn.x );
  float zbAcross = dot( zbWp.xz, zbWt );
  float zbStreak = 0.35 + 0.65 * smoothstep( 0.35, 0.75, zbNoise( vec2( zbAcross * 2.6, zbWp.y * 0.22 ) ) * 0.7 + zbNoise( vec2( zbAcross * 9.0, zbWp.y * 0.6 ) ) * 0.3 );
  float zbOr = zbUp + zbSide * 0.6 * zbStreak;
  // drying in patches: crowns and open spots first
  float zbPatch = zbNoise( zbWp.xz * 0.35 + zbWp.y * 0.2 ) * 0.6 + zbNoise( zbWp.xz * 1.7 ) * 0.4;
  float zbSoak = smoothstep( zbPatch - 0.25, zbPatch + 0.05, zbAtmoP.w * 1.25 - 0.1 ) * zbEx * zbOr;
  float zbFilm = smoothstep( zbPatch - 0.2, zbPatch + 0.05, zbAtmoQ.x * 1.25 - 0.1 ) * zbEx * ( zbUp + zbSide * 0.45 * zbStreak );
  float zbMetal = clamp( metalnessFactor, 0.0, 1.0 );
  float zbPoro = smoothstep( 0.35, 0.85, roughnessFactor ) * ( 1.0 - zbMetal );
  #ifdef USE_CLEARCOAT
  zbPoro *= 1.0 - clearcoat;
  #endif
  // darkening: a porous face fills its pores and loses the diffuse scatter at its surface
  diffuseColor.rgb *= mix( 1.0, mix( 0.9, 0.64, zbPoro ), zbSoak );
  // gloss: sealed faces at once, porous ones only once the film stands on them, and then as a smeared sheen (the
  // film follows the texture of the paver or the aggregate: no sharp mirror outside the puddles)
  float zbGl = mix( 0.1, mix( 0.42, 0.24 + 0.09 * ( 1.0 - zbUp ), zbFilm ), zbPoro );
  roughnessFactor = mix( roughnessFactor, min( roughnessFactor, zbGl ), zbFilm * mix( 1.0, zbFilm, zbPoro ) );
  // standing water in the low spots of open ground (the hero ground authors its own basins)
  float zbN2 = zbNoise( zbWp.xz * 0.28 ) * 0.7 + zbNoise( zbWp.xz * 1.3 ) * 0.3;
  float zbThr = mix( 0.82, 0.64, zbAtmoP.y );
  float zbPud = smoothstep( zbThr, zbThr + 0.05, zbN2 ) * smoothstep( 0.03, 0.18, zbAtmoP.y ) * zbUp * zbEx * ( 1.0 - smoothstep( 0.25, 0.45, zbWp.y ) );
  diffuseColor.rgb *= mix( 1.0, 0.55, zbPud );
  roughnessFactor = mix( roughnessFactor, 0.025, zbPud );
  zbAtPud = zbPud;
  zbAtW = zbFilm;
}
#endif
`;

  // prepended to lights_fragment_begin: after every material (the hero ground included) has set its normal
  const ripple = /* glsl */ `
#if defined( STANDARD )
if ( zbAtmoP.x > 0.02 && zbAtmoR.x > 0.5 ) {
  #ifdef ZB_OWN_WET
  float zbRp = hgPud, zbRw = hgWetF;
  #else
  float zbRp = zbAtPud, zbRw = zbAtW;
  #endif
  if ( zbRp + zbRw > 0.02 ) {
    vec3 zbRwp = cameraPosition + transpose( mat3( viewMatrix ) ) * ( - vViewPosition );
    vec2 zbRg = zbRipple( zbRwp.xz, zbAtmoP.z );
    float zbRa = clamp( zbAtmoP.x * 1.6, 0.0, 1.0 ) * ( zbRp * 0.22 + zbRw * 0.06 );
    // fade with distance: the rings are a few millimetres high and vanish into the film past ~25 m
    zbRa *= 1.0 - smoothstep( 8.0, 25.0, length( vViewPosition ) );
    normal = normalize( normal + ( viewMatrix * vec4( - zbRg.x * zbRa, 0.0, - zbRg.y * zbRa, 0.0 ) ).xyz );
  }
}
#endif
`;

  const fog = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    // Beer-Lambert: fogDensity is the extinction coefficient sigma (1/m), set by the atmosphere each frame
    float fogFactor = 1.0 - exp( - fogDensity * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`;
  return { pars, wet, ripple, fog };
}

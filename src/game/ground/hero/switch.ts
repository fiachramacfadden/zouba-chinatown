// Hero ground switch, kept tiny so the engine can ask it without loading the hero code: off by default,
// on with ?heroGround=1 or localStorage zb.heroGround = '1' (?heroGround=0 turns it off again).
export function heroGroundEnabled(): boolean {
  try {
    if (/[?&]heroGround=1/.test(location.search)) return true;
    if (/[?&]heroGround=0/.test(location.search)) return false;
    return localStorage.getItem('zb.heroGround') !== '0'; // on by default
  } catch {
    return false;
  }
}

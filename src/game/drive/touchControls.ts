// On-screen driving controls for phones and tablets. The controls themselves are the interface's
// (src/ui/touch/touchControls.ts: steering track, pedals, handbrake, get out, camera); this module
// hands them the driving code's own touch state, so they write straight into driveInput's
// `touchDrive` instead of pressing keys.
import { touchDrive } from './driveInput';
import { setTouchDriving as set, touchWanted } from '../../ui/touch/touchControls';

export { touchWanted };

/** Show or hide the driving controls (called every frame; cheap when nothing changes). */
export const setTouchDriving = (driving: boolean) => set(driving, touchDrive);

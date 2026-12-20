import type { PanResponderCallbacks } from "react-native";

export type InspectionPhotoSwipe = "previous" | "next" | "close";

const dominantAxis = 1.3;

export function inspectionPhotoSwipe(dx: number, dy: number): InspectionPhotoSwipe | null {
  const horizontal = Math.abs(dx);
  const vertical = Math.abs(dy);
  if (horizontal >= 48 && horizontal >= vertical * dominantAxis) {
    return dx < 0 ? "next" : "previous";
  }
  if (dy <= -64 && vertical >= horizontal * dominantAxis) {
    return "close";
  }
  return null;
}

export function inspectionPhotoSwipeResponder(
  enabled: boolean,
  onSwipe: (action: InspectionPhotoSwipe) => void,
) {
  let multipleTouches = false;
  return {
    // The photo surface has no buttons or scrolling of its own. Start here
    // before a move can be intercepted or PanResponder resets dx/dy on grant.
    onStartShouldSetPanResponderCapture: (_event, g) => enabled && g.numberActiveTouches === 1,
    onPanResponderGrant: (_event, g) => { multipleTouches = g.numberActiveTouches !== 1; },
    onPanResponderStart: (_event, g) => { if (g.numberActiveTouches > 1) multipleTouches = true; },
    onPanResponderMove: (_event, g) => { if (g.numberActiveTouches > 1) multipleTouches = true; },
    onPanResponderTerminate: () => { multipleTouches = true; },
    onPanResponderRelease: (_event, g) => {
      if (!enabled || multipleTouches || g.numberActiveTouches > 1) return;
      const action = inspectionPhotoSwipe(g.dx, g.dy);
      if (action) onSwipe(action);
    },
  } satisfies PanResponderCallbacks;
}

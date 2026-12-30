// Curated HD-2D light emitter & atmosphere metadata measured via ASF extract_scene_lights.py
// against the 5 HD 1280x720 stage plates (mapped to 480x270 logical space).
// Flicker rates stay in 0.22–0.30 Hz with shallow depth (0.12–0.18) per hd2d-presentation.md.

export const PLATE_LIGHTING = {
  town_plate: {
    fgKey: "fg_town",
    singleSpan: false,
    ambient: [46, 36, 52],
    mist: { color: "rgba(255, 226, 168, 0.075)", y: 158, h: 42, speed: 5.5 },
    rimTint: "gold",
    lights: [
      { x: 35.5,  y: 92.4, r: 62, strength: 0.62, color: "#ffca52", rgb: [255, 202, 82],  hz: 0.25, depth: 0.14, phase: 0.71, kind: "torch" },
      { x: 169.9, y: 92.5, r: 62, strength: 0.60, color: "#ffca42", rgb: [255, 202, 66],  hz: 0.25, depth: 0.14, phase: 0.33, kind: "torch" },
      { x: 310.4, y: 92.5, r: 62, strength: 0.60, color: "#ffc747", rgb: [255, 199, 71],  hz: 0.25, depth: 0.14, phase: 0.94, kind: "torch" },
      { x: 444.6, y: 92.4, r: 62, strength: 0.62, color: "#ffd455", rgb: [255, 212, 85],  hz: 0.25, depth: 0.14, phase: 0.09, kind: "torch" },
      { x: 106.7, y: 53.6, r: 84, strength: 0.44, color: "#ffe099", rgb: [255, 224, 153], hz: 0.18, depth: 0.06, phase: 0.62, kind: "window" },
      { x: 240.1, y: 53.5, r: 84, strength: 0.44, color: "#ffe099", rgb: [255, 224, 153], hz: 0.18, depth: 0.06, phase: 0.24, kind: "window" },
      { x: 373.4, y: 53.5, r: 84, strength: 0.44, color: "#ffe099", rgb: [255, 224, 153], hz: 0.18, depth: 0.06, phase: 0.85, kind: "window" },
    ],
  },
  forest_plate: {
    fgKey: "fg_forest",
    singleSpan: false,
    ambient: [28, 44, 42],
    mist: { color: "rgba(154, 228, 178, 0.095)", y: 152, h: 52, speed: 7.5 },
    rimTint: "gold",
    lights: [
      { x: 62.6,  y: 93.5, r: 64, strength: 0.56, color: "#ffd8a2", rgb: [255, 216, 162], hz: 0.24, depth: 0.14, phase: 0.33, kind: "torch" },
      { x: 174.6, y: 93.2, r: 64, strength: 0.54, color: "#ffc980", rgb: [255, 201, 128], hz: 0.24, depth: 0.14, phase: 0.47, kind: "torch" },
      { x: 306.0, y: 93.5, r: 64, strength: 0.54, color: "#ffd48d", rgb: [255, 212, 141], hz: 0.24, depth: 0.14, phase: 0.71, kind: "torch" },
      { x: 418.1, y: 93.4, r: 66, strength: 0.58, color: "#ffac50", rgb: [255, 172, 80],  hz: 0.24, depth: 0.14, phase: 0.09, kind: "torch" },
      { x: 108.5, y: 23.0, r: 78, strength: 0.38, color: "#e6ffbe", rgb: [230, 255, 190], hz: 0.16, depth: 0.05, phase: 0.62, kind: "window" },
    ],
  },
  plate: {
    fgKey: "fg_dungeon",
    singleSpan: false,
    ambient: [30, 28, 54],
    mist: { color: "rgba(128, 118, 188, 0.085)", y: 156, h: 48, speed: 6.5 },
    rimTint: "gold",
    lights: [
      { x: 59.6,  y: 84.8, r: 76, strength: 0.58, color: "#ffac50", rgb: [255, 172, 80],  hz: 0.28, depth: 0.16, phase: 0.24, kind: "torch" },
      { x: 179.0, y: 84.5, r: 76, strength: 0.58, color: "#ffae50", rgb: [255, 174, 80],  hz: 0.28, depth: 0.16, phase: 0.62, kind: "torch" },
      { x: 300.8, y: 84.9, r: 76, strength: 0.59, color: "#ffb255", rgb: [255, 178, 85],  hz: 0.28, depth: 0.16, phase: 0.85, kind: "torch" },
      { x: 420.1, y: 84.9, r: 76, strength: 0.57, color: "#ffb257", rgb: [255, 178, 87],  hz: 0.28, depth: 0.16, phase: 0.47, kind: "torch" },
    ],
  },
  throne_plate: {
    fgKey: "fg_dungeon",
    singleSpan: true,
    ambient: [52, 22, 30],
    mist: { color: "rgba(255, 92, 46, 0.095)", y: 156, h: 52, speed: 9.0 },
    rimTint: "redTint",
    lights: [
      { x: 18.8,  y: 109.1, r: 76, strength: 0.64, color: "#ff5930", rgb: [255, 89, 48],  hz: 0.30, depth: 0.18, phase: 0.62, kind: "torch" },
      { x: 94.2,  y: 118.2, r: 70, strength: 0.58, color: "#ff4a2b", rgb: [255, 74, 43],  hz: 0.30, depth: 0.18, phase: 0.47, kind: "torch" },
      { x: 170.5, y: 119.2, r: 74, strength: 0.62, color: "#ff5331", rgb: [255, 83, 49],  hz: 0.30, depth: 0.18, phase: 0.09, kind: "torch" },
      { x: 309.3, y: 119.2, r: 72, strength: 0.60, color: "#ff5230", rgb: [255, 82, 48],  hz: 0.30, depth: 0.18, phase: 0.71, kind: "torch" },
      { x: 385.9, y: 117.4, r: 74, strength: 0.60, color: "#ff4d2c", rgb: [255, 77, 44],  hz: 0.30, depth: 0.18, phase: 0.85, kind: "torch" },
      { x: 461.1, y: 109.1, r: 76, strength: 0.62, color: "#ff572f", rgb: [255, 87, 47],  hz: 0.30, depth: 0.18, phase: 0.24, kind: "torch" },
      { x: 46.9,  y: 144.3, r: 86, strength: 0.55, color: "#ff7526", rgb: [255, 117, 38], hz: 0.26, depth: 0.15, phase: 0.94, kind: "lava" },
      { x: 435.1, y: 141.3, r: 86, strength: 0.54, color: "#ff6420", rgb: [255, 100, 32], hz: 0.26, depth: 0.15, phase: 0.33, kind: "lava" },
    ],
  },
  frost_plate: {
    fgKey: "fg_frost",
    singleSpan: false,
    ambient: [22, 42, 72],
    mist: { color: "rgba(136, 224, 255, 0.095)", y: 158, h: 50, speed: 8.5 },
    rimTint: "coldTint",
    lights: [
      { x: 22.0,  y: 88.0,  r: 62, strength: 0.50, color: "#7ce8ff", rgb: [124, 232, 255], hz: 0.22, depth: 0.12, phase: 0.15, kind: "torch" },
      { x: 145.0, y: 88.0,  r: 62, strength: 0.50, color: "#7ce8ff", rgb: [124, 232, 255], hz: 0.22, depth: 0.12, phase: 0.45, kind: "torch" },
      { x: 240.0, y: 88.0,  r: 66, strength: 0.52, color: "#a8f2ff", rgb: [168, 242, 255], hz: 0.22, depth: 0.12, phase: 0.72, kind: "torch" },
      { x: 335.0, y: 88.0,  r: 62, strength: 0.50, color: "#7ce8ff", rgb: [124, 232, 255], hz: 0.22, depth: 0.12, phase: 0.28, kind: "torch" },
      { x: 453.0, y: 88.0,  r: 62, strength: 0.50, color: "#7ce8ff", rgb: [124, 232, 255], hz: 0.22, depth: 0.12, phase: 0.88, kind: "torch" },
      { x: 137.6, y: 64.4,  r: 72, strength: 0.42, color: "#b6f4ff", rgb: [182, 244, 255], hz: 0.18, depth: 0.06, phase: 0.24, kind: "crystal" },
      { x: 342.8, y: 65.0,  r: 72, strength: 0.40, color: "#b6f4ff", rgb: [182, 244, 255], hz: 0.18, depth: 0.06, phase: 0.85, kind: "crystal" },
    ],
  },
};

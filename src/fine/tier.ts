/** How much of the high-quality look this computer can manage: 3 is all of it, 2 is drawn at a lower resolution, 1 also leaves out the lit air and reflections of what is on screen. */
export const tier = { level: 3 }

/** Seconds in a row that were too slow to walk smoothly. */
export const settle = (slow: number, fps: number, gone: number) => (fps < 40 && gone < 2000 ? slow + 1 : 0)

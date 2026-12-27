/** What the car is doing, for the dashboard on the screen. Changes with every picture, so it lives outside React, and apart from the road itself, so the first download stays small. */
export const wheel = { /** Metres a second. */ speed: 0, /** Metres to the lookout and which way: above nought is straight on. */ lookout: 0, /** Turns the car round where it stands. */ turn: () => {} }

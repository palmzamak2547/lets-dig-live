/** Contact is a normalized phase. Runtime can retime the anticipation independently. */
export const actions = {
  idle:         [2.5,    true,  'Idle_Loop'],
  look:         [3.05,   true,  'Idle_Talking_Loop'],
  walk:         [1.02,   true,  'Walk_Loop'],
  run:          [.684,   true,  'Jog_Fwd_Loop'],
  turnLeft:     [.498,   false],
  turnRight:    [.475,   false],
  start:        [.381,   false, 'Walk_Loop'],
  stop:         [.397,   false, 'Walk_Loop'],
  swingPick:    [.605,   false, '', .54],
  strikePick:   [.618,   false, '', .54],
  swingDrill:   [.49,    false, '', .54],
  strikeDrill:  [.525,   false, '', .54],
  swingHammer:  [.725,   false, '', .54],
  strikeHammer: [.745,   false, '', .54],
  hit:          [.414,   false, 'Hit_Chest'],
  climb:        [.866,   true],
  fall:         [1.48,   true,  'Jump_Loop'],
  land:         [.532,   false, 'Jump_Land', .22],
  carry:        [1.19,   true,  'Crouch_Fwd_Loop'],
  tired:        [2.386,  true],
  cheer:        [1.146,  true],
  dizzy:        [1.632,  true],
  knockout:     [1.024,  false],
  dig:          [.959,   false, '', .465],
  hop:          [.72,    false, '', .77],
  wave:         [1.22,   false],
  shop:         [1.95,   false, 'Interact']
} as const

export type State = keyof typeof actions
export const states = Object.keys(actions) as State[]
export const gait = (state:State) => state === 'walk' || state === 'run' || state === 'carry'
export const mining = (state:State) => state.startsWith('swing') || state.startsWith('strike') || state === 'dig'

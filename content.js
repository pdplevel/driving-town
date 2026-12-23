// Every spoken line, and who lives in the town. Names are spelled here the way they sound.
export const WHO = {
  rori: { say: 'Rory', shirt: '#ff6fa5', hair: '#6b3f22', skin: '#f0c19a', long: true },
  kylo: { say: 'Kylo', shirt: '#2f8fef', hair: '#2a1d16', skin: '#d9a273' },
  royce: { say: 'Royce', shirt: '#ffb21e', hair: '#3a2718', skin: '#c98f63' }
};
export const WHERE = {
  school: { say: 'the school', icon: '🏫' }, bakery: { say: 'the bakery', icon: '🥐' }, toys: { say: 'the toy shop', icon: '🧸' },
  fire: { say: 'the fire station', icon: '🚒' }, kylo: { say: "Kylo's house", icon: '🏠' }, bay: { say: 'the car park', icon: '🅿️' }, beach: { say: 'the beach', icon: '🏖️' }, boats: { say: 'the boats', icon: '⛵' }, camp: { say: 'the camp', icon: '⛺' }
};
const N = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
export function voiceLines() {
  const L = {
    hello: 'Good morning, driver! Ready to go?', belt: 'First, click your seat belt.', beltAgain: 'Everybody in? Click the seat belts.', go: 'Hold the green pedal to go. Let go to stop.',
    turnL: 'Turn left.', turnR: 'Turn right.', turnS: 'Go straight.', detour: "That's a different way. Let's explore!",
    red: 'Red light. Let go to stop.', redWait: 'Good stopping! People can cross now.', green: 'Green light. Off we go!', still: 'Still red. Wait for green.',
    sign: 'Stop sign. Stop, then look both ways.', signGood: 'Good stop. All clear!', rolled: 'Stop signs mean stop all the way.',
    zebra: 'Someone wants to cross. Let go to stop.', zebraGood: 'You stopped for them. That was kind!', skipped: 'Oh! Someone was waiting to cross.',
    replayRed: 'Uh oh. That light was red. Look what they saw!', replayPerson: 'Whoa! Look what they saw!', again: "Let's try that again.",
    stopHere: 'Here we are. Let go to stop.', missed: "Oops, we went past. Let's drive around again.", bump: 'Whoops! Leave some room.', side: "Let's stay on our side of the road.", kerb: 'Bump!',
    lot: 'Time to park.', takenBay: 'Someone is parked there.', backOut: 'Now we go backwards. Hold the pedal.', forward: 'And forwards again.',
    thanks0: 'Thank you! That was a great ride.', thanks1: 'We made it! Thanks for driving me.', thanks2: 'You are a careful driver. Thank you!', free: 'Drive anywhere you like!',
    smash1: 'Smash!', smash2: 'Boom! Right through!', smash3: 'Look at them fly!', jump1: 'Up we go!', jump2: 'We are flying!', boost: 'Super speed!', tunnel: 'A tunnel! Honk the horn!', sea: 'Look! I can see the sea!',
    wheel: 'Turn the wheel to steer.'
  };
  for (const [w, p] of Object.entries(WHO)) {
    L['meet_' + w] = `${p.say} needs a ride. Follow the glowing line!`; L['hi_' + w] = `Hi! It's me, ${p.say}!`;
    for (const [k, q] of Object.entries(WHERE)) if (k !== 'bay') L[`to_${w}_${k}`] = `Can you take me to ${q.say === "Kylo's house" ? 'my house' : q.say}, please?`;
  }
  for (let n = 1; n <= 6; n++) { L['bayfind' + n] = `Can you park in number ${N[n]}?`; L['bayis' + n] = `That's number ${N[n]}.`; L['bayok' + n] = `Number ${N[n]}! You found it.`; }
  // Only the rides that exist in the game are recorded.
  const used = new Set(['to_rori_beach', 'to_rori_bakery', 'to_kylo_camp', 'to_royce_boats', 'to_royce_beach']); for (const k of Object.keys(L)) if (k.startsWith('to_') && !used.has(k)) delete L[k];
  return L;
}

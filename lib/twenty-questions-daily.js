/*
 * A year of daily answers, one per day from the first puzzle on, chosen to be
 * fun and not too hard, with seasonal ones only on their days (pancakes on Shrove
 * Tuesday, a pumpkin at Halloween, a Christmas tree on Christmas Day). The
 * rest of a season's answers stay unseasonal, so the month doesn't give them
 * away. After a year it starts again.
 *
 * Server-side only: never import this from a page, or the answers ship to the
 * browser.
 */

export const DAILY_START = '2026-12-08'

// Each month's answers in date order, from 8 December 2026 to 7 December 2027
const MONTHS = [
  ['2026-12-08', [
    'fridge', 'penguin', 'scarf', 'polar bear', 'submarine', 'harp', 'snake', 'magnet', 'pyramid', 'peanut',
    'anchor', 'bowling ball', 'sponge', 'skyscraper', 'hourglass', 'dice', 'bridge', 'Christmas tree', 'tooth', 'yo-yo',
    'ostrich', 'jigsaw puzzle', 'party hat', 'fireworks',
  ]],
  ['2027-01-01', [
    'calendar', 'toothbrush', 'mirror', 'kettle', 'giraffe', 'banana', 'bicycle', 'pillow', 'rhinoceros', 'grapefruit',
    'piano', 'paperclip', 'hedgehog', 'toaster', 'carrot', 'lighthouse', 'teddy bear', 'fox', 'soup', 'rocket',
    'slippers', 'orange (the fruit)', 'dolphin', 'alarm clock', 'plate', 'kangaroo', 'toast', 'balloon', 'snail', 'sofa',
    'tiger',
  ]],
  ['2027-02-01', [
    'pencil', 'duck', 'strawberry', 'lamp', 'zebra', 'tractor', 'biscuit', 'frog', 'pancake', 'guitar',
    'cactus', 'bus', 'octopus', 'rose', 'chocolate', 'shark', 'ladder', 'grapes', 'camel', 'football (the ball)',
    'tortoise', 'scissors', 'mushroom', 'helicopter', 'butterfly', 'sandwich', 'crown', 'squirrel',
  ]],
  ['2027-03-01', [
    'daffodil', 'lamb', 'kite', 'paintbrush', 'rainbow', 'tulip', 'watering can', 'bee', 'spade', 'earthworm',
    'wellington boots', 'puddle', 'caterpillar', 'birthday cake', 'trumpet', "bird's nest", 'leprechaun', 'sheep', 'raincoat', 'flower pot',
    'oak tree', 'goldfish', 'swing', 'chick', 'basket', 'rabbit', 'hot cross bun', 'Easter egg', 'hammer', 'parrot',
    'lettuce',
  ]],
  ['2027-04-01', [
    'whoopee cushion', 'chicken', 'sunglasses', 'lemon', 'train', 'teapot', 'koala', 'bubble wrap', 'magnifying glass', 'pineapple',
    'cow', 'astronaut', 'violin', 'potato', 'swan', 'skateboard', 'tomato', 'castle', 'hamster', 'picnic blanket',
    'crayon', 'the Earth', 'dragon', 'cherry', 'flamingo', 'compass', 'pizza', 'ant', 'trampoline', 'peacock',
  ]],
  ['2027-05-01', [
    'daisy', 'wheelbarrow', 'hippopotamus', 'lightsaber', 'taco', 'lawnmower', 'ladybird', 'tennis racket', 'avocado', 'deer',
    'hot air balloon', 'bandage', 'watermelon', 'drum', 'crab', 'paper aeroplane', 'kiwi (the fruit)', 'museum', 'otter', 'honey',
    'tent', 'sunflower', 'turtle', 'lollipop', 'wristwatch', 'gorilla', 'tape measure', 'milkshake', 'mountain', 'wasp',
    'canoe',
  ]],
  ['2027-06-01', [
    'cupcake', 'lion', 'paddling pool', 'sun hat', 'ice lolly', 'seagull', 'bucket', 'beach', 'lemonade', 'goat',
    'rubber duck', 'barbecue', 'dragonfly', 'cricket bat', 'electric fan', 'peach', 'frisbee', 'pelican', 'necktie', 'trophy',
    'the Sun', 'starfish', 'pigeon', 'microwave', 'corn on the cob', 'jellyfish', 'postbox', 'raspberry', 'whale', 'flip-flops',
  ]],
  ['2027-07-01', [
    'sandcastle', 'ice cream', 'surfboard', 'Statue of Liberty', 'deckchair', 'crocodile', 'sun cream', 'plum', 'tennis ball', 'sloth',
    'water pistol', 'caravan', 'beach ball', 'Eiffel Tower', 'lobster', 'map', 'camera', 'seashell', 'popcorn', 'the Moon',
    'mosquito', 'rowing boat', 'grasshopper', 'suitcase', 'passport', 'aeroplane', 'palm tree', 'hammock', 'coconut', 'snorkel',
    'campfire',
  ]],
  ['2027-08-01', [
    'windmill', 'cheetah', 'flag', 'lizard', 'roller coaster', 'pear', 'robot', 'cat', 'book', 'panda',
    'scooter', 'elephant', 'cucumber', 'garden sprinkler', 'hot dog', 'telescope', 'mermaid', 'blackberry (the fruit)', 'carousel', 'water balloon',
    'sleeping bag', 'tambourine', 'backpack', 'volcano', 'moth', 'dog', 'calculator', 'fork', 'spoon', 'thunderstorm',
    'stapler',
  ]],
  ['2027-09-01', [
    'school bus', 'pencil case', 'apple', 'ruler (for measuring)', 'globe', 'eraser', 'lunchbox', 'blackboard', 'acorn', 'conker',
    'badger', 'umbrella', 'wizard hat', 'scarecrow', 'mole (the animal)', 'haystack', 'jumper', 'leaf', 'pirate ship', 'treasure chest',
    'raccoon', 'apple pie', 'bread', 'jam', 'onion', 'library', 'ukulele', 'tea', 'goose', 'coffee',
  ]],
  ['2027-10-01', [
    'hot water bottle', 'blanket', 'spider', 'bat (the animal)', 'cauldron', 'toffee apple', 'magpie', 'broomstick', 'skeleton', 'ghost',
    'black cat', 'wolf', 'vampire', 'mummy (the Egyptian kind)', 'pine cone', 'owl', 'crow', 'lantern', 'toadstool', 'witch',
    'chimpanzee', 'zombie', 'werewolf', 'candy floss', 'chocolate bar', 'rake', 'haunted house', "Frankenstein's monster", 'mask', 'sweets',
    'pumpkin',
  ]],
  ['2027-11-01', [
    'sock', 'gloves', 'fire engine', 'sparkler', 'bonfire', 'toffee', 'chessboard', 'computer', 'paint', 'saxophone',
    'poppy', 'dinosaur', "Rubik's cube", 'postage stamp', 'envelope', 'mouse (the animal)', 'cheese', 'Mickey Mouse', 'toilet', 'chopsticks',
    'television', 'cranberry', 'sweet potato', 'maple leaf', 'turkey', 'shopping bag', 'shopping trolley', 'radiator', 'fireplace', 'bagpipes',
  ]],
  ['2027-12-01', [
    'advent calendar', 'saucepan', 'llama', 'harmonica', 'doughnut', 'traffic light', 'parachute',
  ]],
]

const DAY = 86400000
const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))

export const DAILY = MONTHS.flatMap(([start, things]) => {
  const offset = Math.round((utc(start) - utc(DAILY_START)) / DAY)
  return things.map((thing, i) => ({ day: offset + i, thing }))
}).map((x, i, all) => {
  // Each month must pick up exactly where the last left off
  if (x.day !== i) throw new Error(`Daily answers out of step at ${x.thing} (day ${x.day}, index ${i})`)
  return x.thing
})

if (DAILY.length !== 365) throw new Error(`Expected 365 daily answers, got ${DAILY.length}`)

// Puzzle number for a date (1 on the first day), or null before it
export function puzzleNumber(iso) {
  const n = Math.round((utc(iso) - utc(DAILY_START)) / DAY) + 1
  return n >= 1 ? n : null
}

export function dailyThing(iso) {
  const n = puzzleNumber(iso)
  return n ? DAILY[(n - 1) % DAILY.length] : null
}

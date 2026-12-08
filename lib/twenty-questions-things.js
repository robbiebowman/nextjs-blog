// The things the game can think of: everyday, unambiguous and guessable in
// twenty questions. A name that could mean two things says which one.
export const THINGS = [
  // animals
  'dog', 'cat', 'horse', 'cow', 'pig', 'sheep', 'goat', 'chicken', 'duck', 'rabbit',
  'hedgehog', 'squirrel', 'fox', 'badger', 'deer', 'wolf', 'bear', 'polar bear', 'panda', 'lion',
  'tiger', 'elephant', 'giraffe', 'zebra', 'hippopotamus', 'rhinoceros', 'kangaroo', 'koala', 'camel', 'gorilla',
  'chimpanzee', 'sloth', 'bat (the animal)', 'mouse (the animal)', 'hamster', 'otter', 'beaver', 'dolphin', 'whale', 'shark',
  'octopus', 'jellyfish', 'crab', 'lobster', 'goldfish', 'salmon', 'seahorse', 'starfish', 'penguin', 'owl',
  'eagle', 'parrot', 'flamingo', 'swan', 'peacock', 'pigeon', 'robin', 'ostrich', 'crocodile', 'snake',
  'tortoise', 'frog', 'lizard', 'butterfly', 'bee', 'ant', 'spider', 'snail', 'ladybird', 'mosquito',
  'earthworm', 'dinosaur', 'unicorn', 'dragon',
  // vegetable: plants, food and things made from plants
  'apple', 'banana', 'orange', 'lemon', 'strawberry', 'grape', 'pineapple', 'watermelon', 'cherry', 'coconut',
  'avocado', 'tomato', 'potato', 'carrot', 'onion', 'garlic', 'broccoli', 'mushroom', 'pumpkin', 'sweetcorn',
  'pea', 'chilli pepper', 'rose', 'sunflower', 'daisy', 'tulip', 'cactus', 'oak tree', 'palm tree', 'Christmas tree',
  'grass', 'seaweed', 'acorn', 'pine cone', 'holly', 'bread', 'rice', 'pasta', 'popcorn', 'chocolate',
  'coffee', 'tea', 'peanut', 'pizza', 'sandwich', 'chips', 'pancake', 'cake', 'porridge', 'toast',
  'paper', 'book', 'newspaper', 'cotton wool', 'pencil', 'wooden spoon', 'chopsticks', 'cardboard box', 'violin', 'cricket bat',
  'rope', 'basket', 'matchstick', 'cork', 'tissue',
  // mineral: metal, stone, glass, plastic and other non-living stuff
  'diamond', 'gold', 'salt', 'sand', 'pebble', 'brick', 'mountain', 'volcano', 'iceberg', 'snowman',
  'key', 'coin', 'spoon', 'fork', 'scissors', 'hammer', 'nail', 'screwdriver', 'padlock', 'safety pin',
  'paperclip', 'bicycle', 'car', 'bus', 'train', 'aeroplane', 'helicopter', 'rocket', 'submarine', 'tractor',
  'smartphone', 'laptop', 'television', 'computer mouse', 'headphones', 'camera', 'clock', 'wristwatch', 'light bulb', 'battery',
  'fridge', 'kettle', 'toaster', 'washing machine', 'umbrella', 'mirror', 'window', 'glasses', 'saucepan', 'mug',
  'wine glass', 'bottle', 'plastic bag', 'football (the ball)', 'tennis racket', 'skateboard', 'trumpet', 'piano', 'drum', 'guitar',
  'crown', 'ring', 'trophy', 'medal', 'magnet', 'compass', 'telescope', 'robot', 'lighthouse', 'bridge',
  'Eiffel Tower', 'statue', 'bell', 'anchor', 'sword', 'shopping trolley', 'lego brick', 'marble (the toy)', 'teapot', 'candle',
  'toothbrush', 'traffic light', 'postbox', 'satellite', 'snow globe',
  // other: places, weather, space, abstractions and things of mixed make
  'the Moon', 'the Sun', 'star', 'rainbow', 'cloud', 'lightning', 'snowflake', 'tornado', 'ocean', 'river',
  'desert', 'island', 'forest', 'cave', 'beach', 'fire', 'wind', 'shadow', 'echo', 'dream',
  'music', 'the internet', 'time', 'love', 'birthday party', 'joke', 'school', 'hospital', 'library',
  'castle', 'pyramid', 'song', 'kiss', 'wedding', 'money', 'Santa Claus', 'ghost', 'sneeze', 'hug',
  'football match', 'holiday', 'the alphabet', 'password', 'Wi-Fi',
]

export function randomThing() {
  return THINGS[Math.floor(Math.random() * THINGS.length)]
}

import { createHash, randomInt } from "node:crypto";

// Each quiz row contains a prompt, the correct answer, and two alternatives.
type Quiz = readonly [prompt: string, answer: string, wrongChoiceA: string, wrongChoiceB: string];
type Sequence = readonly [scene: string, first: string, second: string, third: string];
type Props = readonly [first: string, second: string, third: string, wrongChoiceA: string, wrongChoiceB: string];

const movieClues: readonly Quiz[] = [
  ["🦖 🏝️ 🚙", "Jurassic Park", "King Kong", "Jumanji"],
  ["🐠 🌊 🔎", "Finding Nemo", "Shark Tale", "The Little Mermaid"],
  ["👨‍🍳 🐀 🇫🇷", "Ratatouille", "Chef", "Flushed Away"],
  ["🏠 🎈 👴", "Up", "Coco", "Inside Out"],
  ["🚢 🧊 💔", "Titanic", "Cast Away", "Jaws"],
  ["🦁 👑 🌅", "The Lion King", "Madagascar", "The Jungle Book"],
  ["👻 🚫 🚒", "Ghostbusters", "Casper", "Hotel Transylvania"],
  ["🏠 👦 🎄 🪤", "Home Alone", "Elf", "The Santa Clause"],
  ["🧙‍♂️ 💍 🌋", "The Lord of the Rings", "The Wizard of Oz", "The Chronicles of Narnia"],
  ["🤖 🌱 🚀", "WALL-E", "Robots", "Big Hero 6"],
  ["🚗 🕰️ ⚡", "Back to the Future", "Cars", "Speed Racer"],
  ["👽 🚲 🌕", "E.T. the Extra-Terrestrial", "Alien", "Men in Black"],
];

const crewQuestions: readonly Quiz[] = [
  ["Who guides the actors' performances on set?", "Director", "Film editor", "Composer"],
  ["Who puts the recorded shots together into a scene?", "Film editor", "Costume designer", "Casting director"],
  ["Who writes the script?", "Screenwriter", "Camera operator", "Makeup artist"],
  ["Who finds and auditions actors for roles?", "Casting director", "Composer", "Film editor"],
  ["Who designs the characters' outfits?", "Costume designer", "Sound mixer", "Location scout"],
  ["Who writes the movie's original music?", "Composer", "Film editor", "Prop master"],
  ["Who looks for real places where a scene could be filmed?", "Location scout", "Makeup artist", "Camera operator"],
  ["Who applies makeup to create a character's look?", "Makeup artist", "Screenwriter", "Composer"],
  ["Who handles the objects actors use in a scene?", "Prop master", "Casting director", "Film editor"],
  ["Who operates the camera during a take?", "Camera operator", "Costume designer", "Composer"],
  ["Who plans how to perform a movie stunt safely?", "Stunt coordinator", "Casting director", "Film editor"],
  ["Who is responsible for the overall look of the sets?", "Production designer", "Sound mixer", "Screenwriter"],
];

const continuityQuestions: readonly Quiz[] = [
  ["Before the cut, Mia's glass was full. What breaks continuity in the next shot?", "The glass is suddenly empty", "The camera is now closer", "Mia is still holding the glass"],
  ["Leo is wearing a blue scarf. What breaks continuity across the cut?", "The scarf turns red", "We see him from the side", "He is still wearing the scarf"],
  ["A door was left wide open. What breaks continuity in the next shot?", "The door is suddenly shut", "We see the other side of the door", "The door is still wide open"],
  ["A candle is lit when the camera cuts away. What breaks continuity when it cuts back?", "The flame is gone", "The shot is tighter", "The candle is still lit"],
  ["An actor is holding a map in her left hand. What breaks continuity across an immediate cut?", "The map switches hands", "The camera moves closer", "The map stays in her left hand"],
  ["A car's headlights are off. What breaks continuity when we cut to the same moment?", "The headlights are suddenly on", "We see the car from the front", "The headlights stay off"],
  ["A suitcase is closed before the cut. What breaks continuity in the next shot?", "The suitcase is suddenly open", "The camera shows its handle", "The suitcase stays closed"],
  ["A wall clock reads 3:00. What breaks continuity in a close-up of the same moment?", "The clock reads 7:00", "The clock fills the frame", "The clock still reads 3:00"],
  ["A table has two plates on it. What breaks continuity in the next shot?", "A third plate appears", "We see the table from above", "There are still two plates"],
  ["The window is covered in rain. What breaks continuity when we cut to the same window?", "The glass is completely dry", "We see the rain more clearly", "The glass is still wet"],
  ["A letter has been torn in half. What breaks continuity in the next shot?", "The letter is suddenly whole", "We get a close-up of the letter", "The tear is still visible"],
  ["An actor's hat is on the chair. What breaks continuity in the very next shot?", "The hat is suddenly on his head", "The chair is seen from behind", "The hat is still on the chair"],
];

// Each scene lists its three shots in story order.
const shotSequences: readonly Sequence[] = [
  ["A character unlocks a door", "Take out the key", "Turn the key in the lock", "Push the door open"],
  ["A character opens a can", "Pick up the sealed can", "Pull the tab", "Pour the drink into a glass"],
  ["A character reads a sealed letter", "Pick up the envelope", "Open the envelope", "Read the letter"],
  ["A character arrives at the cinema", "Show the ticket at the entrance", "Find the assigned seat", "Watch the opening scene"],
  ["A character turns on a lamp with no bulb", "Screw in the bulb", "Flip the switch", "See the room light up"],
  ["A character makes popcorn from loose kernels", "Put the kernels in the popper", "Hear the kernels pop", "Empty the popcorn into a bowl"],
  ["A character takes a printed photo out of a camera", "Aim the camera", "Press the shutter", "Take the print from the camera"],
  ["A character answers a call", "Hear the phone ring", "Answer the call", "Hear the caller say hello"],
  ["A character posts a handwritten note", "Write the note", "Seal it in an envelope", "Drop the envelope in the mailbox"],
  ["A character blows out birthday candles", "Light the candles", "Blow out the flames", "Watch smoke rise from the wicks"],
  ["A character catches an elevator", "Press the call button", "Wait for the doors to open", "Step into the elevator"],
  ["A character gets out of bed", "Hear the alarm go off", "Switch off the alarm", "Put on slippers and stand up"],
];

// Each tray has three visible props followed by two that were never on it.
const propTrays: readonly Props[] = [
  ["Brass key", "Red scarf", "Pocket watch", "Sunglasses", "Aviator cap"],
  ["Flashlight", "Compass", "Rain boots", "Binoculars", "Thermos"],
  ["Train ticket", "Postcard", "Umbrella", "Suitcase", "Wristwatch"],
  ["Deck of cards", "Top hat", "Silk ribbon", "Bow tie", "Hand mirror"],
  ["Tea cup", "Silver spoon", "Sugar bowl", "Coffee mug", "Salt shaker"],
  ["Toy robot", "Walkie-talkie", "Notebook", "Calculator", "Toy rocket"],
  ["Baseball glove", "Whistle", "Water bottle", "Tennis racket", "Scorecard"],
  ["Paintbrush", "Sketchbook", "Apron", "Ruler", "Glue stick"],
  ["Clapperboard", "Film reel", "Gaffer tape", "Megaphone", "Slate marker"],
  ["Toy sword", "Leather belt", "Wooden shield", "Knight helmet", "Feathered cap"],
  ["Recipe book", "Rolling pin", "Oven mitt", "Measuring cup", "Kitchen timer"],
  ["Pearl necklace", "Velvet pouch", "Brooch", "Gold bracelet", "Silver ring"],
];

export interface GameStep {
  prompt: string;
  choices: readonly string[];
  answer: string;
  next?: GameStep;
}

export type ShiftGameName = "Guess the Movie" | "Crew Call" | "Spot the Continuity Error" | "Edit the Scene" | "Prop Recall";

interface ShiftGame {
  name: ShiftGameName;
  first: GameStep;
  solution: string;
}

function shuffled<T>(items: readonly T[]): T[] {
  const choices = [...items];
  for (let index = choices.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1);
    [choices[index], choices[swap]] = [choices[swap]!, choices[index]!];
  }
  return choices;
}

function quiz(name: ShiftGameName, [prompt, answer, ...alternatives]: Quiz): ShiftGame {
  return { name, first: { prompt, choices: shuffled([answer, ...alternatives]), answer }, solution: answer };
}

const gameTypes = [
  movieClues.map(([clue, ...choices]) => () => quiz("Guess the Movie", [`Name the movie from these clues.\n\n**${clue}**`, ...choices])),
  crewQuestions.map((question) => () => quiz("Crew Call", question)),
  continuityQuestions.map((question) => () => quiz("Spot the Continuity Error", question)),
  shotSequences.map(([scene, first, second, third]) => () => {
    const choices = shuffled([first, second, third]);
    return {
      name: "Edit the Scene",
      solution: [first, second, third].join(" → "),
      first: {
        prompt: `**${scene}**\n\nChoose the first shot.`, choices, answer: first,
        next: { prompt: `**${scene}**\n\n1. ${first}\n2. **Choose the second shot.**`, choices: choices.filter((shot) => shot !== first), answer: second },
      },
    };
  }),
  propTrays.map(([first, second, third, ...alternatives]) => () => {
    const props = [first, second, third];
    const answer = props[randomInt(props.length)]!;
    return {
      name: "Prop Recall",
      solution: answer,
      first: {
        prompt: `Memorize these props, then hide the tray.\n\n**${props.join(" · ")}**`, choices: ["Hide the tray"], answer: "Hide the tray",
        next: { prompt: "Which prop was on the tray?", choices: shuffled([answer, ...alternatives]), answer },
      },
    };
  }),
] satisfies Array<Array<() => ShiftGame>>;

function orderedFor<T>(items: readonly T[], seed: string): T[] {
  return items.map((item, index) => ({ item, rank: createHash("sha256").update(`${seed}:${index}`).digest("hex") }))
    .sort((left, right) => left.rank.localeCompare(right.rank))
    .map(({ item }) => item);
}

export function selectShiftGame(player: string, shiftNumber: number): ShiftGame {
  // A player gets each type once every five shifts and each prompt once per cycle.
  const turn = shiftNumber - 1;
  const type = orderedFor(gameTypes, player)[turn % gameTypes.length]!;
  const visit = Math.floor(turn / gameTypes.length);
  const prompts = orderedFor(type, `${player}:prompts`);
  return prompts[visit % prompts.length]!();
}

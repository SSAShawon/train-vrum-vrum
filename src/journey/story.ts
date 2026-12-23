/** Everything the railway says out loud. */
export interface Place {
  name: string;
  line: string;
  /** Which side of the sky the words settle in. */
  side: "left" | "right";
  /** Shade behind the words, taken from this world's own shadows. */
  dusk: string;
  spots: { name: string; line: string }[];
}

export const OPENING = {
  title: "THE WORLD IS BIGGER THAN YOU IMAGINE.",
  line: "One train. Endless worlds. An extraordinary journey awaits.",
  start: "START THE JOURNEY",
};

export const FINALE = {
  title: "EVERY JOURNEY LEADS TO A NEW BEGINNING.",
  again: "RIDE AGAIN",
};

export const PLACES: Place[] = [
  {
    name: "The Alpine Express",
    line: "Above the last village, even the echoes wear snow.",
    side: "left",
    dusk: "16 44 96",
    spots: [
      { name: "The frozen lake", line: "Skate to the middle and you can hear the glacier think." },
      { name: "Silberhorn village", line: "Fifteen chimneys, one church bell, no locked doors." },
      { name: "The summit", line: "First light touches it nine minutes before anyone else." },
    ],
  },
  {
    name: "The Enchanted Forest",
    line: "The trees here were old when maps were young.",
    side: "right",
    dusk: "4 34 36",
    spots: [
      { name: "The lantern caps", line: "They brighten a little when someone tells the truth." },
      { name: "The veil falls", line: "Every night, when no one is looking, the water climbs back up." },
      { name: "The hollow oak", line: "Put your ear to the bark. It is halfway through a story." },
    ],
  },
  {
    name: "The Coastal Line",
    line: "The rails run so close to the sea that gulls ride for free.",
    side: "right",
    dusk: "104 44 62",
    spots: [
      { name: "The keeper's light", line: "Lit at dusk by the same family for six generations." },
      { name: "Marisol", line: "Every house is painted the color of the boat it waits for." },
      { name: "The glass shallows", line: "Swim past the second rock and the water forgets to be cold." },
    ],
  },
  {
    name: "The Desert Route",
    line: "Every dune is on its way somewhere. None of them hurry.",
    side: "left",
    dusk: "112 40 30",
    spots: [
      { name: "The buried astrolabe", line: "It still tells the time, if you know which star to ask." },
      { name: "The temple of noon", line: "Built so that, one day a year, it casts no shadow at all." },
      { name: "The last well", line: "Leave a coin. Take a name for the road." },
    ],
  },
  {
    name: "The Midnight City",
    line: "Nobody remembers who left the lights on.",
    side: "left",
    dusk: "5 9 40",
    spots: [
      { name: "The paper moon", line: "The city built its own, for the nights the real one is late." },
      { name: "The night line", line: "A train every four minutes, until the stars go out." },
      { name: "The mirror canal", line: "There is a second city down there. Its lights come on first." },
    ],
  },
  {
    name: "The Skyflower Valley",
    line: "Where the morning keeps its blossoms floating in the clouds.",
    side: "right",
    dusk: "94 48 96",
    spots: [
      { name: "The moonpetal", line: "It opens only once a day, and only for someone who is arriving." },
      { name: "The cloudfall", line: "Water that never reaches the ground, and never seems to mind." },
      { name: "The lantern bridge", line: "Every lantern holds a wish that someone let go of on purpose." },
    ],
  },
];

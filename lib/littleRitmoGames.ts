// Little Ritmo: Class Mode for FS1 and FS2 (ages 3–5), in the teacher Game
// Library. The games themselves are in public/little-ritmo.html; keep this
// list in step with its GAMES (npm run check:curriculum checks the keys).

export interface LittleRitmoGame {
  key: string;
  title: string;
  description: string;
  teaches: string;
  emoji: string;
  color: string;
}

export const LITTLE_RITMO_GAMES: LittleRitmoGame[] = [
  {
    key: "birdbear",
    title: "Bird or Bear",
    description: "High music is the little bird, low music is the big bear. Fly with your arms up high, or stomp low like a bear.",
    teaches: "High and low sounds (pitch), with the whole body.",
    emoji: "🐦",
    color: "#CFE7FF",
  },
  {
    key: "tortoise",
    title: "Tortoise or Rabbit",
    description: "Slow music is the tortoise, fast music is the rabbit. Walk slowly, or hop quickly on the spot.",
    teaches: "Slow and fast (tempo).",
    emoji: "🐢",
    color: "#D8F5C8",
  },
  {
    key: "lion",
    title: "Shh, the Lion is Sleeping",
    description: "Quiet music lets the lion sleep; loud music wakes him up! Tiptoe and whisper, or stretch tall and roar.",
    teaches: "Quiet and loud (dynamics).",
    emoji: "🦁",
    color: "#FFE7B8",
  },
  {
    key: "sunny",
    title: "Sunny Day, Rainy Day",
    description: "Happy music brings the sun, sad music brings the rain. Copy the face: a big smile, or a sad face.",
    teaches: "Happy and sad music (major and minor mood).",
    emoji: "☀️",
    color: "#FFF3B0",
  },
];

export const littleRitmoHref = (key: string) => `/little-ritmo?game=${encodeURIComponent(key)}`;

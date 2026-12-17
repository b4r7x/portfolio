import type { PortfolioProject } from "./model";

export const brokebotProject = {
  slug: "brokebot",
  name: "brokebot",
  year: "2025",
  status: "open source",
  description: "A private AI chat that runs its model in the browser.",
  href: "https://github.com/b4r7x/brokebot",
  live: "brokebot.b4r7.dev",
  intro:
    "A private chat app: a WebLLM model runs on your device, so the conversations stay there. Online models are opt-in, on your own OpenRouter key.",
  facts: ["WebLLM in a web worker, or OpenRouter", "brokebot.b4r7.dev", "React 19, TypeScript, Vite, Dexie"],
  media: {
    kind: "figure",
    alt: "The brokebot mark in 3D ASCII: a frowning robot with headphones and a ring on its antenna, shrugging its open hands beside a dollar coin. The picked step turns the robot and its coin to that step's pose.",
  },
  exhibit: { label: "System" },
  system: [
    {
      label: "01 / load",
      title: "A local model on first visit",
      detail: "Llama 3.2 3B loads in a web worker; the 5.5 MB WebLLM runtime comes only then.",
    },
    {
      label: "02 / attach",
      title: "Files and voice",
      detail:
        ".txt and .md files up to 10 MB join the prompt, cut to 200,000 characters. Whisper base transcribes speech.",
    },
    {
      label: "03 / store",
      title: "Everything stays in IndexedDB",
      detail:
        "Chats, folders, files and settings. The OpenRouter key is AES-GCM encrypted under a non-exportable key.",
    },
    {
      label: "04 / opt-in",
      title: "Online only when you choose",
      detail: "OpenRouter gets the prompt, attached text and the last 10 messages.",
    },
    {
      label: "05 / cache",
      title: "Offline after one visit",
      detail: "A service worker caches the app. A downloaded model answers with no connection.",
    },
  ],
  decisions: [
    {
      title: "Local by default",
      detail: "Nothing leaves the device until you pick an online model.",
    },
    {
      title: "No shared key",
      detail: "brokebot ships no API key; zero-cost and paid models run on your OpenRouter account.",
    },
    {
      title: "Heavy parts on first use",
      detail: "Model runtimes and the 21 MB onnxruntime binary load when needed, then stay cached.",
    },
  ],
  limits:
    "Local models need WebGPU (Chrome or Edge 113+) and 4 GB of RAM. Export is JSON only. Zero-cost OpenRouter models may log prompts for training. The name nods to its cloneathon start, sometimes coded on vibes.",
} as const satisfies PortfolioProject;

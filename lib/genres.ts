// Genre Music Video: setiap genre ada arah visual sendiri (masuk ke prompt) dan gambar contoh asli
// (dijana dengan Swdbot, dicache oleh /api/genre-img/[id] di pelayan).
export interface Genre { id: string; label: string; tags: string; src: string; visual: string }

export const GENRES: Genre[] = [
  { id: "live-performance", label: "Live Performance", tags: "Livehouse · Festival", src: "https://swdbot.io/media/cmxg65rpt01svnv0f7anh5i0x_1796823287553_eb19e292.png",
    visual: "live concert performance: band on a club or festival stage, singer at the mic, crowd with raised hands, spotlights, haze and colourful beams, raw high energy" },
  { id: "hip-hop", label: "Hip-Hop MV", tags: "Hip-Hop · Story", src: "https://swdbot.io/media/cmxg67ss701t3nv0f4x10jo14_1796823398757_84770743.png",
    visual: "hip-hop music video: confident rapper and crew in streetwear, gritty city streets at night, graffiti, neon reflections on wet asphalt, low-angle wide lens, swagger and storytelling" },
  { id: "lofi-travel", label: "Retro Lo-fi Travel Diary", tags: "Film · Lifestyle", src: "https://swdbot.io/media/cmxg67vcw01t7nv0fnymh64xz_1796823402731_1861943d.png",
    visual: "retro lo-fi travel diary: traveller on trains, streets and coastlines, 35mm film grain, faded warm colours, light leaks, nostalgic handheld diary feel" },
  { id: "emo-rnb", label: "Emo R&B", tags: "Emo · R&B", src: "https://swdbot.io/media/cmxg67xdj01tbnv0f4yj7wpqx_1796823411259_1f265cc9.png",
    visual: "emo R&B: heartbroken singer in a dim bedroom or empty city at night, rain on windows, moody blue and magenta light, intimate close-ups, glossy emotional mood" },
  { id: "latin", label: "Passionate Latin", tags: "Latin · Reggaeton", src: "https://swdbot.io/media/cmxg67zft01tfnv0f02nea6hz_1796823417648_546d0c4a.png",
    visual: "passionate Latin / reggaeton: dancers moving energetically on colourful streets at sunset, swirling dresses, palm trees, warm golden light, vibrant saturated colours, festive crowd" },
  { id: "vaporwave", label: "Vaporwave Retro", tags: "Vaporwave · Pop", src: "https://swdbot.io/media/cmxg681id01tjnv0f6z6bnter_1796823420446_2ab62085.png",
    visual: "vaporwave retro pop: pink and purple sunset grid, statue busts, palm trees, chrome reflections, VHS scanlines, pastel neon glow, dreamy 80s–90s aesthetic" },
  { id: "jazz", label: "Gilded Jazz", tags: "Jazz · Instrumental", src: "https://swdbot.io/media/cmxg683hu01tnnv0fn4cir7d9_1796823431636_f9ca30a6.png",
    visual: "gilded jazz: elegant singer and musicians in a 1920s art-deco lounge, vintage microphone, saxophone, golden warm light, brass and velvet, rich shadows, luxurious mood" },
  { id: "chinese-aesthetic", label: "Chinese-aesthetic", tags: "Oriental aesthetics", src: "https://swdbot.io/media/cmxg685ij01trnv0f71054kuw_1796823436702_6f570107.png",
    visual: "Chinese aesthetic: graceful performer in flowing traditional silk, misty lakes, stone bridges, willow branches, red lanterns, soft ink-painting colour palette, poetic and serene" },
  { id: "western", label: "Vintage Western", tags: "Country · Rap", src: "https://swdbot.io/media/cmxg687ib01tvnv0fvcrck8qx_1796823444471_c694f11c.png",
    visual: "vintage western: cowboy-style singer in a dusty desert town at golden hour, saloon and wooden buildings, horses, warm sepia film tones, wide cinematic frames" },
  { id: "bw-darkwave", label: "High-Contrast B&W", tags: "Cold wave · Dark wave · Techno", src: "https://swdbot.io/media/cmxg689hn01tznv0fprj0tsvr_1796823450108_d33c0b90.png",
    visual: "high-contrast black and white dark-wave / techno: stark silhouettes in a dark industrial space, harsh strobes through smoke, deep blacks and bright whites, geometric shadows, minimal and intense; the whole video is monochrome" },
  { id: "idol-group", label: "Idol Group", tags: "Idol · K-pop", src: "https://swdbot.io/media/cmxg68bgn01u3nv0fow02i9o6_1796823456185_d6ea4d40.png",
    visual: "idol group: performers in matching stylish stage outfits doing synchronized choreography on glossy colourful sets, LED panels, confetti, polished high-key lighting, energetic K-pop style" },
  { id: "acoustic-forest", label: "Acoustic Forest", tags: "Folk · Country · Ballad", src: "https://swdbot.io/media/cmxg68dh101u7nv0fwx8xumbc_1796823465165_41642e58.png",
    visual: "acoustic forest: singer with an acoustic guitar in a sunlit forest, light rays through tall trees, soft mist, earthy green and gold tones, calm intimate mood" },
  { id: "pastoral", label: "Pastoral Moments", tags: "Folk · Nature", src: "https://swdbot.io/media/cmxg68ffu01ubnv0feg0cr0y7_1796823474765_7c87bee6.png",
    visual: "pastoral moments: gentle scenes in golden fields and countryside at sunrise, mountains in the distance, breeze through grass, soft pastel sky, peaceful natural light" },
  { id: "open-country", label: "Open Country", tags: "Country · Storytelling", src: "https://swdbot.io/media/cmxg68hkv01ufnv0fl0ifvneo_1796823482464_bd82cdc3.png",
    visual: "open country storytelling: singer by an old pickup truck on an empty highway through wide prairie at sunset, big dramatic sky, warm Americana colours" },
];

export const genreBy = (label: string) => GENRES.find((g) => g.label === label);
export const genreImg = (g: Genre) => `/api/genre-img/${g.id}`;

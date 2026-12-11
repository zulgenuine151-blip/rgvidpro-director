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
  // Genre tempatan & popular (Dis 2026) — gambar contoh asli dijana dengan Swdbot
  { id: "dangdut", label: "Dangdut Joget", tags: "Dangdut · Joget", src: "https://swdbot.io/media/cmxiq1o7s08m0lj0fjteih09y_1796977648434_62e921a0.png",
    visual: "dangdut joget: glamorous singer in a sparkly sequin kebaya-style stage dress with a vintage microphone, swaying on a colourful village festival stage at night, bulb lights and tinsel curtain, kendang drummer and keyboard player, happy crowd doing joget dance, warm pink and gold festive light, joyful bouncy energy" },
  { id: "balada-melayu", label: "Balada Melayu", tags: "Ballad · Malay pop", src: "https://swdbot.io/media/cmxiq1sd608m4lj0fna281h95_1796977657398_b278f793.png",
    visual: "Malay ballad: heartfelt singer in simple traditional Malay clothing by the window of an old wooden kampung house at dusk, rain on the glass, soft orange lamp light, coconut trees against a purple sky, slow intimate close-ups, melancholic romantic mood, gentle film grain" },
  { id: "rock-kapak", label: "Rock Kapak 80an", tags: "Malay rock · 80s", src: "https://swdbot.io/media/cmxiq1xqg08m8lj0f7rpyi172_1796977664055_1b564c7e.png",
    visual: "1980s Malay rock (rock kapak) concert: long-haired rock singer in a leather jacket and ripped jeans belting into the mic, big-haired guitarist shredding a solo, retro smoky stage with red and amber spotlights and lens flares, crowd raising fists, grainy VHS-era colour, raw powerful energy" },
  { id: "nasyid-raya", label: "Nasyid & Raya", tags: "Nasyid · Festive", src: "https://swdbot.io/media/cmxiq22m908mclj0fpowbkktu_1796977671061_0f0dcad0.png",
    visual: "nasyid and Hari Raya festive: group of singers in matching pastel baju Melayu and songkok singing in harmony on the veranda of a traditional kampung house, glowing pelita oil lamps, ketupat decorations, family smiling nearby, warm golden evening light, peaceful joyful togetherness" },
  { id: "rock-metal", label: "Rock / Metal", tags: "Rock · Metal", src: "https://swdbot.io/media/cmxiq273e08mklj0fc83cr9d6_1796977677907_22dd4e4d.png",
    visual: "heavy rock / metal: band playing in a dark abandoned warehouse, vocalist screaming into the mic, guitarist headbanging, drummer on a big kit, falling sparks, harsh white and red backlight through thick smoke, gritty high contrast, aggressive energy and fast cuts" },
  { id: "edm-festival", label: "EDM Festival", tags: "EDM · Dance", src: "https://swdbot.io/media/cmxiq2br108mslj0f7dxrm8oi_1796977749712_ae97a486.png",
    visual: "EDM festival: DJ raising a hand behind a glowing booth on a huge outdoor main stage at night, giant LED screens, lasers sweeping over a massive cheering crowd, confetti cannons and CO2 jets on the drop, vivid cyan, magenta and violet, euphoric energy" },
  { id: "phonk-drift", label: "Phonk Drift", tags: "Phonk · Car culture", src: "https://swdbot.io/media/cmxiq2gal08n4lj0f8cxy3a8g_1796977764390_f8174277.png",
    visual: "phonk drift: unbranded modified sports car drifting sideways on an empty wet city highway at night, thick tyre smoke lit purple and red by neon, driver in a hoodie, light streaks, dark moody grade, aggressive underground vibe, low tracking shots (no car logos or badges)" },
  { id: "anime", label: "Anime Style", tags: "Anime · J-pop", src: "https://swdbot.io/media/cmxiq2kyp08nglj0fzho12wo8_1796977772478_11befc85.png",
    visual: "original anime style (2D cel-shaded hand-drawn animation look): an original character singing on a rooftop at sunset, wind in the hair, city skyline and a passing train below, glowing clouds and floating petals, vibrant colours and lens flares, emotional uplifting mood; original characters only, not from any existing series" },
];

export const genreBy = (label: string) => GENRES.find((g) => g.label === label);
export const genreImg = (g: Genre) => `/api/genre-img/${g.id}`;

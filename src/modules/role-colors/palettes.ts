export const themeNames = { christmas: "Christmas", neon: "Neon Noir", golden: "Golden Hour" };
export type Theme = keyof typeof themeNames;
type Gradients = Record<Theme, [number, number]>;

export const palettes: Record<string, Gradients> = {
  "884336569073430538": { neon: [0x56dafa, 0x758dff], golden: [0xf5bd77, 0xf98f79], christmas: [0xffe6a3, 0xff9670] }, // Popcorn Club
  "1539931792520515664": { neon: [0x53f2cf, 0x48bada], golden: [0x81cbb2, 0xcede83], christmas: [0x4dcba3, 0xbbf8d8] }, // Lobby Guest
  "884362371857010738": { neon: [0xffb866, 0xff748b], golden: [0xf7a755, 0xffe393], christmas: [0xfa727a, 0xffd3ba] }, // First Watch
  "1166395122137702401": { neon: [0x36dba9, 0x80f5ef], golden: [0x67b99d, 0xb6e091], christmas: [0x39c78c, 0x9beb79] }, // Popcorn Ready
  "884362598882095115": { neon: [0xb1ffaf, 0x41e6cd], golden: [0xc8e385, 0xffe19a], christmas: [0xa2f6ec, 0x76baff] }, // Episode In
  "958194238464589855": { neon: [0xff7362, 0xff57b8], golden: [0xff8556, 0xffd175], christmas: [0xf34d68, 0xff9a67] }, // Screen Regular
  "899674014576943114": { neon: [0xffe485, 0xff95bd], golden: [0xffe8b4, 0xffad76], christmas: [0xf7ba67, 0xfff1c6] }, // Binge Mode
  "958194508942692382": { neon: [0x3bffc4, 0x48a6ff], golden: [0x73ded1, 0xeadf92], christmas: [0x48d4b4, 0xcaffed] }, // Fan Favorite
  "888061074967003157": { neon: [0xcafa52, 0x52f9b1], golden: [0xe9ed76, 0xffaa54], christmas: [0x88eb72, 0xffe176] }, // Top Binger
  "987545777079463946": { neon: [0xff529b, 0xc57aff], golden: [0xff736a, 0xffbc99], christmas: [0xff5064, 0xfff1e3] }, // Screen Icon
  "987545950589452298": { neon: [0x987aff, 0xf78afa], golden: [0xd598ed, 0xff989c], christmas: [0x98cfff, 0xf8faff] }, // Critically Acclaimed
  "884362849743433758": { neon: [0xff456b, 0xffb352], golden: [0xff515e, 0xffd362], christmas: [0xff4056, 0xffd84e] }, // Film Cord Legend
  "884369265740881921": { neon: [0x90949c, 0xb5b9c4], golden: [0x999592, 0xbcb7b1], christmas: [0x90949c, 0xb5b9c4] }, // Muted
  "1547620233672527992": { neon: [0xffe875, 0xff9e41], golden: [0xfff2a6, 0xeba33f], christmas: [0xffb436, 0xfff6a8] }, // ◈ Gold Patron
  "1547620389381996634": { neon: [0xd5ffff, 0x63bfff], golden: [0xfff2e6, 0x85dafe], christmas: [0x70d4ff, 0xf5ffff] }, // ✧ Diamond Patron
  "1554877299906711592": { neon: [0x58ec85, 0xcbea67], golden: [0x8ad697, 0xe4db77], christmas: [0x32c991, 0xa8ef80] }, // Server Partner
  "975421447516348467": { neon: [0xff907c, 0xff5daa], golden: [0xffa283, 0xe57791], christmas: [0xff8796, 0xffd69b] }, // Guest of Honour
  "1569568062854664192": { neon: [0xe698ff, 0x859aff], golden: [0xff9fce, 0xc79bfd], christmas: [0xff5779, 0xffb9d8] }, // Events Team
  "898922047625904169": { neon: [0x44caff, 0x617fff], golden: [0x7edfed, 0x7295ea], christmas: [0x59baff, 0xbff9ff] }, // Community Moderator
  "894209572351385632": { neon: [0xa36aff, 0x56ebff], golden: [0xb291ff, 0xf983ad], christmas: [0x22d594, 0xf1ffbc] }, // Community Administrator
  "1540550776210985030": { neon: [0x97faff, 0xe2a3ff], golden: [0xffcc9c, 0xf78dac], christmas: [0x5bea99, 0xffe38c] }, // Co Owner
  "1105325800695271425": { neon: [0xfff2fe, 0xff67df], golden: [0xfff6ce, 0xffa34d], christmas: [0xfff4cd, 0xff394f] }, // Owner
};

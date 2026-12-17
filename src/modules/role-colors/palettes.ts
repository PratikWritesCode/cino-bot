export const themeNames = { christmas: "Christmas", neon: "Neon Noir", golden: "Golden Hour" };
export type Theme = keyof typeof themeNames;
type RolePalette = Record<Theme, [number] | [number, number]>;

export const palettes: Record<string, RolePalette> = {
  "884336569073430538": { neon: [0x56dafa, 0x758dff], golden: [0xf5bd77, 0xf98f79], christmas: [0xf5fbff, 0xa0c8f2] }, // Popcorn Club
  "1539931792520515664": { neon: [0x53f2cf, 0x48bada], golden: [0x81cbb2, 0xcede83], christmas: [0xd6fff5, 0x8adbbd] }, // Lobby Guest
  "884362371857010738": { neon: [0xffb866, 0xff748b], golden: [0xf7a755, 0xffe393], christmas: [0x86b5f5, 0xe2f2ff] }, // First Watch
  "1166395122137702401": { neon: [0x36dba9, 0x80f5ef], golden: [0x67b99d, 0xb6e091], christmas: [0xaff1d1, 0x7dd5ed] }, // Popcorn Ready
  "884362598882095115": { neon: [0xb1ffaf, 0x41e6cd], golden: [0xc8e385, 0xffe19a], christmas: [0xe1faff, 0x85caff] }, // Episode In
  "958194238464589855": { neon: [0xff7362, 0xff57b8], golden: [0xff8556, 0xffd175], christmas: [0x6ea9fa, 0x91e2ff] }, // Screen Regular
  "899674014576943114": { neon: [0xffe485, 0xff95bd], golden: [0xffe8b4, 0xffad76], christmas: [0x70e1b3, 0xdcfff6] }, // Binge Mode
  "958194508942692382": { neon: [0x3bffc4, 0x48a6ff], golden: [0x73ded1, 0xeadf92], christmas: [0xb8deff, 0xf7fcff] }, // Fan Favorite
  "888061074967003157": { neon: [0xcafa52, 0x52f9b1], golden: [0xe9ed76, 0xffaa54], christmas: [0x8be5ff, 0x8ff0c2] }, // Top Binger
  "987545777079463946": { neon: [0xff529b, 0xc57aff], golden: [0xff736a, 0xffbc99], christmas: [0xf3faff, 0x799dff] }, // Screen Icon
  "987545950589452298": { neon: [0x987aff, 0xf78afa], golden: [0xd598ed, 0xff989c], christmas: [0xd5fff1, 0x70dfb5] }, // Critically Acclaimed
  "884362849743433758": { neon: [0xff456b, 0xffb352], golden: [0xff515e, 0xffd362], christmas: [0x60b4ff, 0xffffff] }, // Film Cord Legend
  "884369265740881921": { neon: [0x90949c, 0xb5b9c4], golden: [0x999592, 0xbcb7b1], christmas: [0x91a6bb, 0xc2d1db] }, // Muted
  "1547620233672527992": { neon: [0xffe875, 0xff9e41], golden: [0xfff2a6, 0xeba33f], christmas: [0xbefae5, 0x7ac6ff] }, // ◈ Gold Patron
  "1547620389381996634": { neon: [0xd5ffff, 0x63bfff], golden: [0xfff2e6, 0x85dafe], christmas: [0xffffff, 0x67daff] }, // ✧ Diamond Patron
  "1554877299906711592": { neon: [0x58ec85, 0xcbea67], golden: [0x8ad697, 0xe4db77], christmas: [0x91eaca, 0xeafff7] }, // Server Partner
  "975421447516348467": { neon: [0xff907c, 0xff5daa], golden: [0xffa283, 0xe57791], christmas: [0xf5ffff, 0x79adff] }, // Guest of Honour
  "1569568062854664192": { neon: [0xe698ff, 0x859aff], golden: [0xff9fce, 0xc79bfd], christmas: [0xffffff, 0xdceeff] }, // Events Team
  "898922047625904169": { neon: [0x44caff, 0x617fff], golden: [0x7edfed, 0x7295ea], christmas: [0x5095ff, 0x79dbff] }, // Community Moderator
  "894209572351385632": { neon: [0xa36aff, 0x56ebff], golden: [0xb291ff, 0xf983ad], christmas: [0x19c875, 0x86f6a2] }, // Community Administrator
  "1540550776210985030": { neon: [0x97faff, 0xe2a3ff], golden: [0xffcc9c, 0xf78dac], christmas: [0x42f596, 0x12bd66] }, // Co Owner
  "1105325800695271425": { neon: [0xfff2fe, 0xff67df], golden: [0xfff6ce, 0xffa34d], christmas: [0x00ce68, 0x78ff89] }, // Owner
};

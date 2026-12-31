/** Les styles à comparer. Palettes publiées sur lospec.com, réglées ensuite pour le parc. */
export type Style = {
  id: string;
  name: string;
  text: string;
  palette: string;
  author: string;
  url: string;
  /** Avant de prendre la couleur la plus proche : clarté du noir et du blanc, vivacité, teinte ajoutée aux couleurs claires. */
  light: readonly [number, number];
  /** Moins de 1 : les tons moyens s'éclaircissent, les ombres restent foncées. 1 si absent. */
  middle?: number;
  vivid: number;
  tint: readonly [number, number];
  colors: readonly string[];
};

export const STYLES: readonly Style[] = [
  {
    id: "vivid",
    name: "Vitaminé",
    text: "Couleurs franches et contrastées, eau turquoise. Le plus gai, le plus lisible sur un petit écran.",
    palette: "Endesga 64",
    author: "ENDESGA",
    url: "https://lospec.com/palette-list/endesga-64",
    light: [0, 1.03],
    vivid: 1.25,
    tint: [0, 0],
    colors: (
      "ff0040 131313 1b1b1b 272727 3d3d3d 5d5d5d 858585 b4b4b4 ffffff c7cfdd 92a1b9 657392 424c6e 2a2f4e 1a1932 0e071b 1c121c 391f21 5d2c28 8a4836 " +
      "bf6f4a e69c69 f6ca9f f9e6cf edab50 e07438 c64524 8e251d ff5000 ed7614 ffa214 ffc825 ffeb57 d3fc7e 99e65f 5ac54f 33984b 1e6f50 134c4c 0c2e44 " +
      "00396d 0069aa 0098dc 00cdf9 0cf1ff 94fdff fdd2ed f389f5 db3ffd 7a09fa 3003d9 0c0293 03193f 3b1443 622461 93388f ca52c9 c85086 f68187 f5555d " +
      "ea323c c42430 891e2b 571c27"
    ).split(" "),
  },
  {
    id: "retro",
    name: "Rétro tycoon",
    text: "Verts et bois un peu passés, ambiance des jeux de gestion de 2002.",
    palette: "RollerCoaster Tycoon 2",
    author: "relevée par PixelCrunch",
    url: "https://lospec.com/palette-list/rollercoaster-tycoon-2-color-map",
    light: [0, 0.92],
    vivid: 0.8,
    tint: [0, 0.015],
    colors: (
      "172323 233333 2f4343 3f5353 4b6363 5b7373 6f8383 839797 9fafaf b7c3c3 d3dbdb eff3f3 332f00 3f3b00 4f4b0b 5b5b13 6b6b1f 777b2f 878b3b 979b4f " +
      "a7af5f bbbf73 cbcf8b dfe3a3 432b07 573b0b 6f4b17 7f571f 8f6327 9f7333 b38343 bf9757 cbaf6f dbc787 e7dba3 f7efc3 471b00 5f2b00 773f00 8f5307 " +
      "a76f07 bf8b0f d7a713 f3cb1b ffe72f fff35f fffb8f ffffc3 230000 4f0000 5f0707 6f0f0f 7f1b1b 8f2727 a33b3b b34f4f c76767 d77f7f eb9f9f ffbfbf " +
      "1b3313 233f17 2f4f1f 3b5f27 476f2b 577f33 638f3b 739b43 83ab4b 93bb53 a3cb5f b7db67 1f371b 2f4723 3b532b 4b6337 5b6f43 6f874f 879f5f 9fb76f " +
      "b7cf7f c3db93 cfe7a7 dff7bf 0f3f00 135300 176700 1f7b00 278f07 379f17 47af27 5bbf3f 6fcf57 8bdf73 a3ef8f c3ffb3 4f2b13 63371b 77472b 8b573b " +
      "a76343 bb7353 cf8363 d79773 e3ab83 efbf97 f7cfab ffe3c3 0f1337 272b57 333767 3f4377 53538b 63639b 7777af 8b8bbf 9f9fcf b7b7df d3d3ef efefff " +
      "001b6f 002797 0733a7 0f43bb 1b53cb 2b67df 4387e3 5ba3e7 77bbef 8fd3f3 afe7fb d7f7ff 0b2b0f 0f3717 17471f 23532b 2f633b 3b734b 4f875f 639b77 " +
      "7baf8b 93c7a7 afdbc3 cff3df 3f005f 4b0773 530f7f 5f1f8f 6b2b9b 7b3fab 8753bb 9b67c7 ab7fd7 bf9be7 d7c3f3 f3ebff 3f0000 570000 730000 8f0000 " +
      "ab0000 c70000 e30700 ff0700 ff4f43 ff7b73 ffaba3 ffdbd7 4f2700 6f3300 933f00 b74700 db4f00 ff5300 ff6f17 ff8b33 ffa34f ffb76b ffcb87 ffdba3 " +
      "00332f 003f37 004b43 00574f 076b63 177f77 2b938f 47a7a3 63bbbb 83cfcf abe7e7 cfffff 3f001b 670033 7b0b3f 8f174f a31f5f b7276f db3b8f ef5bab " +
      "f377bb f797cb fbb7df ffd7ef 271300 371f07 472f0f 5b3f1f 6b5333 7b674b 8f7f6b a3937f bbab93 cfc3ab e7dbc3 fff3df 374b4b 435b5b 536b6b 637b7b " +
      "ffb700 ffdb00 ffff00 0f776f 1b837b 278f87 379b97 53b3af 73cbcb 9be3e3 c7ffff 00005f 1b2b8b 273b97 00534b 005b53 005f57 00635b 07675f 0f736b " +
      "2f9793 339b97 53afaf 57b3b3 7bcbcb 000000"
    ).split(" "),
  },
  {
    id: "pastel",
    name: "Pastel",
    text: "Des teintes douces et claires, avec des ombres nettes. Ambiance calme et mignonne.",
    palette: "TinyHS-36",
    author: "TinyJustice24",
    url: "https://lospec.com/palette-list/tinyhs-36",
    light: [0, 1.02],
    middle: 0.8,
    vivid: 1.25,
    tint: [0, 0],
    colors: (
      "dcc3dc b1a6d3 8c7ac2 6e4da8 b56b91 d87e87 f4a5a5 fbcdb1 fee3c7 eef6ff eda92c d17335 b5433b 7d3434 1e1710 362a21 635046 7f6c65 999492 cfb48c " +
      "ffde5c f7e9a1 a5be2f 94d954 b5efa2 6bdca0 5aaa8d 45776d 5c8a82 76a5af 97c2c1 a8d3f5 76aeef 577bc1 3f5592 2d3a7b"
    ).split(" "),
  },
  {
    id: "sunset",
    name: "Fin de journée",
    text: "Sable rosé, bois orangé, ombres violettes : une lumière de soir d'été.",
    palette: "Resurrect 64",
    author: "Kerrie Lake",
    url: "https://lospec.com/palette-list/resurrect-64",
    light: [0, 0.97],
    vivid: 1.05,
    tint: [0.035, 0.03],
    colors: (
      "2e222f 3e3546 625565 966c6c ab947a 694f62 7f708a 9babb2 c7dcd0 ffffff 6e2727 b33831 ea4f36 f57d4a ae2334 e83b3b fb6b1d f79617 f9c22b 7a3045 " +
      "9e4539 cd683d e6904e fbb954 4c3e24 676633 a2a947 d5e04b fbff86 165a4c 239063 1ebc73 91db69 cddf6c 313638 374e4a 547e64 92a984 b2ba90 0b5e65 " +
      "0b8a8f 0eaf9b 30e1b9 8ff8e2 323353 484a77 4d65b4 4d9be6 8fd3ff 45293f 6b3e75 905ea9 a884f3 eaaded 753c54 a24b6f cf657f ed8099 831c5d c32454 " +
      "f04f78 f68181 fca790 fdcbb0"
    ).split(" "),
  },
];

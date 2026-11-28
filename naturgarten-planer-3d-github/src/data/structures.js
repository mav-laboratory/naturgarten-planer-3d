export const STRUCTURES = [
  {
    id: 'gartenhaus',
    name: 'Holz-Gartenhaus (Gründach)',
    category: 'building',
    width: 3.4,
    depth: 2.6,
    height: 2.5,
    color: '#8f6843',
    ecoScore: 10,
    attracts: ['mauerbiene', 'tagpfauenauge'],
    desc: 'Blockbohlen-Gartenhaus mit extensiv begrüntem Sedum-Dach als Regenwasserspeicher & Insektenweide.'
  },
  {
    id: 'haengematte',
    name: 'Hängematte (Holzgestell)',
    category: 'furniture',
    width: 3.1,
    depth: 1.1,
    height: 1.15,
    color: '#c99b63',
    ecoScore: 0,
    attracts: [],
    desc: 'Gebogenes Lärchenholzgestell mit gewebter Baumwoll-Hängematte zum Beobachten von Vögeln & Faltern.'
  },
  {
    id: 'sitzgruppe',
    name: 'Naturholz-Sitzgruppe',
    category: 'furniture',
    width: 2.1,
    depth: 1.8,
    height: 0.85,
    color: '#9c7248',
    ecoScore: 0,
    attracts: [],
    desc: 'Massiver Gartentisch mit zwei Bänken aus heimischer Eiche.'
  },
  {
    id: 'wildbienenhotel',
    name: 'Insekten-Nisthilfe & Sandarium',
    category: 'habitat',
    width: 1.1,
    depth: 0.8,
    height: 1.5,
    color: '#b88c52',
    ecoScore: 15,
    attracts: ['mauerbiene'],
    desc: 'Hartholz-Nisthilfen (3–8 mm Bohrungen), markhaltige Stängel und offener Sandboden für Erdnister.'
  },
  {
    id: 'totholzpyramide',
    name: 'Totholz- & Laubhaufen',
    category: 'habitat',
    width: 1.5,
    depth: 1.4,
    height: 0.8,
    color: '#5c4632',
    ecoScore: 16,
    attracts: ['igel', 'rotkehlchen', 'mauerbiene'],
    desc: 'Alte Baumstämme mit Laubpolster: Lebensraum für Hirschkäfer-Verwandte, Igel und Zaunkönige.'
  },
  {
    id: 'kraeuterspirale',
    name: 'Naturstein-Kräuterspirale',
    category: 'habitat',
    width: 2.0,
    depth: 2.0,
    height: 0.85,
    color: '#888c8a',
    ecoScore: 14,
    attracts: ['mauerbiene', 'schwebfliege', 'tagpfauenauge'],
    desc: 'Trockenmauer-Spirale mit verschiedenen Feuchtezonen für Thymian, Oregano, Salbei & Minze.'
  }
];

export const GROUND_ZONES = [
  {
    id: 'wildwiese',
    name: 'Blumen- & Magerwiese',
    color: '#638f44',
    radius: 1.8,
    ecoScore: 6,
    desc: 'Artenreiche zweischürige Blumenwiese statt intensivem Zierrasen.'
  },
  {
    id: 'naturteich',
    name: 'Naturteich (Flachwasser)',
    color: '#347d96',
    radius: 1.9,
    ecoScore: 15,
    attracts: ['libelle', 'rotkehlchen', 'igel'],
    desc: 'Folienteich mit flacher Uferzone als Vogeltränke und Lebensraum für Libellenlarven.'
  },
  {
    id: 'kiesbeet',
    name: 'Schotter- & Sandarium-Beet',
    color: '#c2b28f',
    radius: 1.5,
    ecoScore: 8,
    attracts: ['mauerbiene'],
    desc: 'Nährstoffarmes Kalkschotter-/Sandbeet für wärmeliebende Wildstauden und Sandbienen.'
  },
  {
    id: 'mulchpfad',
    name: 'Rindenmulch- / Hackschnitzelpfad',
    color: '#6e4e34',
    radius: 1.1,
    ecoScore: 2,
    desc: 'Wasserdurchlässiger Naturpfad durch den Garten.'
  }
];

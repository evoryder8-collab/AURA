import type { BodyFigure } from '@/domain/care'
import type { DemoClient, DemoTherapist } from './model'

/** Stable ids so persisted demo state and sign-in shortcuts survive reloads. */
export const DEMO_THERAPIST_IDS = {
  amara: 'demo-therapist-amara',
  sora: 'demo-therapist-sora',
} as const

export const DEMO_CLIENT_IDS = {
  mira: 'demo-client-mira',
  noa: 'demo-client-noa',
  sage: 'demo-client-sage',
  theo: 'demo-client-theo',
  elias: 'demo-client-elias',
  lena: 'demo-client-lena',
  amina: 'demo-client-amina',
  jonas: 'demo-client-jonas',
  ida: 'demo-client-ida',
  ruben: 'demo-client-ruben',
  clara: 'demo-client-clara',
  marek: 'demo-client-marek',
  tilda: 'demo-client-tilda',
  yuki: 'demo-client-yuki',
  oskar: 'demo-client-oskar',
  henrik: 'demo-client-henrik',
  dario: 'demo-client-dario',
  kofi: 'demo-client-kofi',
  petra: 'demo-client-petra',
  anouk: 'demo-client-anouk',
  bruno: 'demo-client-bruno',
  greta: 'demo-client-greta',
  mateo: 'demo-client-mateo',
  tobias: 'demo-client-tobias',
  saskia: 'demo-client-saskia',
  emeka: 'demo-client-emeka',
  ingrid: 'demo-client-ingrid',
  luca: 'demo-client-luca',
  noor: 'demo-client-noor',
  hugo: 'demo-client-hugo',
  renata: 'demo-client-renata',
  piotr: 'demo-client-piotr',
  maeve: 'demo-client-maeve',
  stellan: 'demo-client-stellan',
  carmen: 'demo-client-carmen',
  casper: 'demo-client-casper',
  bettina: 'demo-client-bettina',
  rafael: 'demo-client-rafael',
  ayumi: 'demo-client-ayumi',
  leif: 'demo-client-leif',
  zora: 'demo-client-zora',
  viktor: 'demo-client-viktor',
  priya: 'demo-client-priya',
  anselm: 'demo-client-anselm',
  delphine: 'demo-client-delphine',
  idris: 'demo-client-idris',
} as const

const P = DEMO_THERAPIST_IDS.amara
const W = DEMO_THERAPIST_IDS.sora
const C = DEMO_CLIENT_IDS

type Person = readonly [id: string, preferredName: string, surname: string, dateOfBirth: string, figure: BodyFigure, therapistIds: readonly string[]]

/** The people with a story to walk through (`story.ts`). The sign-in page offers these, and only these. */
const STORY_PEOPLE: readonly Person[] = [
  [C.mira, 'Mira', 'Ellison', '1992-04-12', 'female', [P, W]],
  [C.noa, 'Noa', 'Lindqvist', '1987-09-23', 'female', [P]],
  [C.sage, 'Sage', 'Okafor', '1979-01-30', 'male', [W]],
  [C.theo, 'Theo', 'Brandvold', '1988-03-17', 'male', [P]],
  [C.elias, 'Elias', 'Vargasson', '1995-08-02', 'male', [W]],
  [C.lena, 'Lena', 'Hofmeyr', '1984-11-09', 'female', [P, W]],
  [C.amina, 'Amina', 'Rahimzade', '1990-06-21', 'female', [W]],
  [C.jonas, 'Jonas', 'Winterfeld', '1998-02-14', 'male', [P]],
]

/** The people who fill the rest of the practice with short records. */
const REGULAR_PEOPLE: readonly Person[] = [
  [C.ida, 'Ida', 'Solheimer', '1973-05-27', 'female', [P]],
  [C.ruben, 'Ruben', 'Castellane', '1969-10-05', 'male', [P]],
  [C.clara, 'Clara', 'Montrose', '1981-07-19', 'female', [P, W]],
  [C.marek, 'Marek', 'Dvorin', '1977-12-03', 'male', [P, W]],
  [C.tilda, 'Tilda', 'Vosswell', '1986-09-12', 'female', [P]],
  [C.yuki, 'Yuki', 'Tanabesh', '1993-01-08', 'female', [W]],
  [C.oskar, 'Oskar', 'Nybergh', '1962-04-30', 'male', [W]],
  [C.henrik, 'Henrik', 'Aldervane', '1958-08-11', 'male', [P]],
  [C.dario, 'Dario', 'Fenmoor', '1991-03-26', 'male', [P]],
  [C.kofi, 'Kofi', 'Marrowby', '1983-10-18', 'male', [P]],
  [C.petra, 'Petra', 'Osterwyn', '1976-05-04', 'female', [P]],
  [C.anouk, 'Anouk', 'Verhallen', '1997-02-22', 'female', [W]],
  [C.bruno, 'Bruno', 'Tavermann', '1971-09-09', 'male', [W]],
  [C.greta, 'Greta', 'Hollenweg', '1955-07-15', 'female', [W]],
  [C.mateo, 'Mateo', 'Arrendal', '1989-11-28', 'male', [W]],
  [C.tobias, 'Tobias', 'Renholt', '1974-06-02', 'male', [W]],
  [C.saskia, 'Saskia', 'Wendelmoor', '1979-03-08', 'female', [P]],
  [C.emeka, 'Emeka', 'Thornavale', '1985-06-19', 'male', [P]],
  [C.ingrid, 'Ingrid', 'Falkenrath', '1960-11-02', 'female', [P]],
  [C.luca, 'Luca', 'Perrinvale', '1994-01-27', 'male', [P]],
  [C.noor, 'Noor', 'Halvessen', '1988-08-14', 'female', [P]],
  [C.hugo, 'Hugo', 'Blackwenner', '1967-04-05', 'male', [P]],
  [C.renata, 'Renata', 'Quillfeather', '1972-12-16', 'female', [P]],
  [C.piotr, 'Piotr', 'Zelmarek', '1981-05-30', 'male', [P]],
  [C.maeve, 'Maeve', 'Tarrowin', '1999-09-21', 'female', [P]],
  [C.stellan, 'Stellan', 'Ostrevik', '1955-02-11', 'male', [P]],
  [C.carmen, 'Carmen', 'Vellaroja', '1983-07-07', 'female', [P]],
  [C.casper, 'Casper', 'Windelaar', '1992-10-10', 'male', [P]],
  [C.bettina, 'Bettina', 'Krahenfeld', '1964-10-23', 'female', [W]],
  [C.rafael, 'Rafael', 'Dornavant', '1978-03-15', 'male', [W]],
  [C.ayumi, 'Ayumi', 'Sorrelwood', '1991-12-09', 'female', [W]],
  [C.leif, 'Leif', 'Grantholm', '1959-05-26', 'male', [W]],
  [C.zora, 'Zora', 'Pellingrove', '1986-01-18', 'female', [W]],
  [C.viktor, 'Viktor', 'Almsreiter', '1970-08-31', 'male', [W]],
  [C.priya, 'Priya', 'Lanterngate', '1995-04-24', 'female', [W]],
  [C.anselm, 'Anselm', 'Rookhaven', '1952-09-13', 'male', [W]],
  [C.delphine, 'Delphine', 'Marchevaux', '1980-11-06', 'female', [W]],
  [C.idris, 'Idris', 'Colvenmoor', '1987-06-28', 'male', [W]],
]

/** Every person is invented. The care team on each line is the one record of who sees whom. */
const PEOPLE = [...STORY_PEOPLE, ...REGULAR_PEOPLE]

const assignedTo = (therapistId: string) => PEOPLE.filter(([, , , , , team]) => team.includes(therapistId)).map(([id]) => id)

export function createDemoTherapists(): DemoTherapist[] {
  return [
    {
      id: P,
      preferredName: 'Pratana',
      displayName: 'Pratana Halstrick',
      dateOfBirth: '1991-01-15',
      username: 'pratana',
      email: 'pratana@aura-demo.invalid',
      professionalTitle: 'Massage therapist · practice lead',
      specialties: ['Neck and shoulder care', 'Restorative massage'],
      bio: 'Calm, precise work for necks and shoulders that carry the day.',
      possessive: 'her',
      assignedClientIds: assignedTo(P),
      workingDays: [1, 2, 3, 4, 5, 6],
      availability: { status: 'available', label: 'Openings this week' },
      portrait: { hero: 'portraits/pratana-hero.webp', avatar: 'portraits/pratana-avatar.webp' },
      synthetic: true,
    },
    {
      id: W,
      preferredName: 'Wassana',
      displayName: 'Wassana Schlaepfer',
      dateOfBirth: '1971-01-15',
      username: 'wassana',
      email: 'wassana@aura-demo.invalid',
      professionalTitle: 'Therapeutic massage practitioner',
      specialties: ['Back and whole-body care', 'Progress reviews'],
      bio: 'Thirty years of steady hands and careful listening.',
      assignedClientIds: assignedTo(W),
      workingDays: [1, 2, 3, 4, 5],
      availability: { status: 'available', label: 'Openings this week' },
      portrait: { hero: 'portraits/wassana-hero.webp', avatar: 'portraits/wassana-avatar.webp' },
      synthetic: true,
    },
  ]
}

/** Everyone joined `created`, except Jonas, who booked a first visit only days ago (`joined`). */
export function createDemoClients(created: string, joined: string): DemoClient[] {
  return PEOPLE.map(([id, preferredName, surname, dateOfBirth, figure, therapistIds]) => ({
    id,
    preferredName,
    displayName: `${preferredName} ${surname}`,
    dateOfBirth,
    figure,
    username: preferredName.toLocaleLowerCase(),
    email: `${preferredName.toLocaleLowerCase()}@aura-demo.invalid`,
    phone: '+00 000 000 0000',
    synthetic: true,
    hasStory: STORY_PEOPLE.some(([storyId]) => storyId === id),
    intakeStatus: id === C.jonas ? 'pending' : 'complete',
    active: true,
    assignedTherapistIds: [...therapistIds],
    consents: { healthData: true, photography: false, reminders: true, handoff: false, aiProcessing: false },
    createdAt: id === C.jonas ? joined : created,
  }))
}

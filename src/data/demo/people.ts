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
} as const

const P = DEMO_THERAPIST_IDS.amara
const W = DEMO_THERAPIST_IDS.sora
const C = DEMO_CLIENT_IDS

type Person = readonly [id: string, preferredName: string, surname: string, dateOfBirth: string, figure: BodyFigure, therapistIds: readonly string[]]

/** Every person is invented. The care team on each line is the one record of who sees whom. */
const PEOPLE: readonly Person[] = [
  [C.mira, 'Mira', 'Ellison', '1992-04-12', 'female', [P, W]],
  [C.noa, 'Noa', 'Lindqvist', '1987-09-23', 'female', [P]],
  [C.sage, 'Sage', 'Okafor', '1979-01-30', 'male', [W]],
  [C.theo, 'Theo', 'Brandvold', '1988-03-17', 'male', [P]],
  [C.elias, 'Elias', 'Vargasson', '1995-08-02', 'male', [W]],
  [C.lena, 'Lena', 'Hofmeyr', '1984-11-09', 'female', [P, W]],
  [C.amina, 'Amina', 'Rahimzade', '1990-06-21', 'female', [W]],
  [C.jonas, 'Jonas', 'Winterfeld', '1998-02-14', 'male', [P]],
  [C.ida, 'Ida', 'Solheimer', '1973-05-27', 'female', [P]],
  [C.ruben, 'Ruben', 'Castellane', '1969-10-05', 'male', [P]],
  [C.clara, 'Clara', 'Montrose', '1981-07-19', 'female', [P, W]],
  [C.marek, 'Marek', 'Dvorin', '1977-12-03', 'male', [P, W]],
  [C.tilda, 'Tilda', 'Vosswell', '1986-09-12', 'female', [P]],
  [C.yuki, 'Yuki', 'Tanabesh', '1993-01-08', 'female', [W]],
  [C.oskar, 'Oskar', 'Nybergh', '1962-04-30', 'male', [W]],
]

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
    intakeStatus: id === C.jonas ? 'pending' : 'complete',
    active: true,
    assignedTherapistIds: [...therapistIds],
    consents: { healthData: true, photography: false, reminders: true, handoff: false, aiProcessing: false },
    createdAt: id === C.jonas ? joined : created,
  }))
}

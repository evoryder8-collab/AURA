import { createDemoState, DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from './fixtures'
import {
  appointmentsForTherapist,
  clientsAssignedToTherapist,
  therapistCanAccessClient,
  therapistsForClient,
} from './team'

describe('demo therapist team selectors', () => {
  it('scopes a therapist to assigned clients and their own appointments', () => {
    const state = createDemoState()

    const { mira, sage, elias, lena, amina, clara, marek, yuki, oskar, anouk, bruno, greta, mateo, tobias } = DEMO_CLIENT_IDS
    expect(
      clientsAssignedToTherapist(state, DEMO_THERAPIST_IDS.sora).map((client) => client.id),
    ).toEqual([mira, sage, elias, lena, amina, clara, marek, yuki, oskar, anouk, bruno, greta, mateo, tobias])
    expect(
      appointmentsForTherapist(state, DEMO_THERAPIST_IDS.sora).every(
        (appointment) => appointment.therapistId === DEMO_THERAPIST_IDS.sora,
      ),
    ).toBe(true)
    expect(therapistCanAccessClient(state, DEMO_THERAPIST_IDS.sora, 'demo-client-noa')).toBe(
      false,
    )
  })

  it('allows a client to have overlapping assigned team members', () => {
    const state = createDemoState()

    expect(therapistsForClient(state, 'demo-client-mira').map((item) => item.id)).toEqual([
      DEMO_THERAPIST_IDS.amara,
      DEMO_THERAPIST_IDS.sora,
    ])
  })
})

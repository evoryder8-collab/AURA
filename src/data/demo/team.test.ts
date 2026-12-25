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

    const { mira, sage, noa } = DEMO_CLIENT_IDS
    const hers = clientsAssignedToTherapist(state, DEMO_THERAPIST_IDS.sora).map((client) => client.id)
    expect(hers).toEqual(state.therapists.find((therapist) => therapist.id === DEMO_THERAPIST_IDS.sora)?.assignedClientIds)
    expect(hers).toEqual(expect.arrayContaining([mira, sage]))
    expect(hers).not.toContain(noa)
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

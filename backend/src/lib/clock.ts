/** Single source of "now" so tests can pin the time. */
let override: Date | null = null;

export const clock = {
  now: () => (override ? new Date(override) : new Date()),
  /** Test-only. Pass null to return to real time. */
  set: (d: Date | null) => {
    override = d;
  },
};

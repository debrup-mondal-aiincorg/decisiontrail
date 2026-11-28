// Follow-through rules: plain code, no AI calls. Each decision gets one status
// and the reasons behind it, so the agent and the panel show the same verdict.

export const STATUS = {
  UNFOLLOWED: 'unfollowed', // decided, but no work item links to it
  STALLED: 'stalled', // linked work still open long after the decision
  IN_PROGRESS: 'in-progress', // linked work open, still within the grace period
  SHIPPED_NO_CODE: 'shipped-without-code', // all work done, none has a pull request
  SHIPPED: 'shipped', // all work done and backed by pull requests
};

const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(fromIso, now) {
  if (!fromIso) return null;
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  return Math.floor((now.getTime() - from) / DAY_MS);
}

/**
 * Judges whether a decision was acted on.
 * @param {{decidedOn: string|null}} decision
 * @param {Array<{key: string, done: boolean, pullRequests: number}>} workItems
 *   the work items linked to the decision
 * @param {{now?: Date, staleAfterDays?: number, expectCode?: boolean}} options
 */
export function assessDecision(decision, workItems, options = {}) {
  const now = options.now || new Date();
  const staleAfterDays = options.staleAfterDays ?? 30;
  const expectCode = options.expectCode ?? true;
  const age = daysBetween(decision.decidedOn, now);
  const ageText = age === null ? 'an unknown time' : `${age} days`;

  if (!workItems.length) {
    return { status: STATUS.UNFOLLOWED, reasons: [`Decided ${ageText} ago and no work item links to it.`] };
  }

  const open = workItems.filter((w) => !w.done);
  if (open.length) {
    const keys = open.map((w) => w.key).join(', ');
    if (age !== null && age > staleAfterDays) {
      return { status: STATUS.STALLED, reasons: [`${keys} still open ${ageText} after the decision (limit ${staleAfterDays} days).`] };
    }
    return { status: STATUS.IN_PROGRESS, reasons: [`${keys} open; decided ${ageText} ago.`] };
  }

  const withoutCode = workItems.filter((w) => !w.pullRequests);
  if (expectCode && withoutCode.length === workItems.length) {
    return { status: STATUS.SHIPPED_NO_CODE, reasons: [`All linked work is done but none of it has a pull request.`] };
  }
  return { status: STATUS.SHIPPED, reasons: [`All linked work is done.`] };
}

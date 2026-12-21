// The ground fight has its own fixed step. The host can wake the clock from
// a timer, a render callback or a headless server using the same time source.
export class CombatClock {
  alpha = 1;
  reset() {
    this.alpha = 1;
    this.last = undefined;
    this.remainder = 0;
  }
  advance(now, nearby, step) {
    const ms = 1000 / (nearby ? 30 : 20);
    const elapsed = Math.max(0, now - (this.last ?? now));
    this.last = now;
    // Never repay an entire loading pause as a burst of enemy gunfire.
    this.remainder = (this.remainder || 0) + Math.min(elapsed, ms*3);
    let count = 0;
    while (this.remainder + 1e-7 >= ms && count < 3) {
      this.remainder = Math.max(0, this.remainder - ms);
      step(ms / 1000);
      count++;
    }
    this.remainder %= ms;
    this.alpha = this.remainder/ms;
    return ms - this.remainder;
  }
}

// Run the same sequence on every clock tick, independent of visible rigs.
export function stepGround(dt, infantry, armor, orders, you) {
  orders?.(dt);
  infantry.step(dt, you);
  if (!infantry.assault || infantry.assault.campaign) armor.step(dt, you);
  else if (armor.rounds.length) armor.stepRounds(dt, you);
}

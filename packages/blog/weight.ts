const DAY = 86400000;
const WEEK = 7 * DAY;

export interface Boost {
    amount: number;
    start: Date;
}

export interface Ranking {
    base: number;
    normalBase?: number;
    nextWeek: Date;
    boosts: Boost[];
    score: number;
    nextDecay: Date;
}

// Only the portion inside each band decays at that band's rate.
export function weekly(value: number) {
    return Math.min(value, 20)
        + Math.min(Math.max(value - 20, 0), 10) * 0.6
        + Math.min(Math.max(value - 30, 0), 270) * 0.85
        + Math.max(value - 300, 0) * 0.95;
}

export function initialRanking(base: number, now: Date): Ranking {
    const nextWeek = new Date(now.getTime() + WEEK);
    return { base, nextWeek, boosts: [], score: base, nextDecay: nextWeek };
}

export function rankAt(rank: Ranking, now: Date): Ranking {
    let { base, normalBase } = rank;
    let next = rank.nextWeek.getTime();
    while (next <= now.getTime()) {
        base = weekly(base);
        if (normalBase !== undefined) normalBase = weekly(normalBase);
        next += WEEK;
    }
    const nextWeek = new Date(next);
    const boosts: Boost[] = [];
    let score = base;
    for (const boost of rank.boosts) {
        const start = boost.start.getTime();
        const days = Math.max(0, Math.floor((now.getTime() - start) / DAY));
        const remaining = boost.amount * (days ? 0.95 : 1) * (days >= 2 ? 0.85 : 1)
            * (days >= 3 ? 0.75 : 1) * 0.95 ** Math.max(days - 3, 0);
        if (remaining < 0.005) continue;
        boosts.push(boost);
        score += remaining;
        next = Math.min(next, start + (days + 1) * DAY);
    }
    return { base, ...(normalBase !== undefined ? { normalBase } : {}), boosts, nextWeek,
        score: Math.round(score * 100) / 100, nextDecay: new Date(next) };
}

export function recommendationRank(rank: Ranking, level: number | null, now: Date, fallback: number) {
    const next = rankAt(rank, now);
    if (level === null) {
        next.base = next.normalBase ?? fallback;
        delete next.normalBase;
    } else {
        next.normalBase ??= fallback;
        next.base = level * 10;
    }
    return rankAt(next, now);
}

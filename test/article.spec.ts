import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialRanking, rankAt, recommendationRank, weekly } from '../packages/blog/weight';

const day = (n: number) => new Date(n * 86400000);

test('article weight decays progressively and catches up exactly once', () => {
    assert.deepEqual([2, 20, 30, 40, 300, 400].map(weekly), [2, 20, 26, 34.5, 255.5, 350.5]);
    const rank = initialRanking(40, day(0));
    const updated = rankAt(rank, day(14));
    assert.equal(updated.base, weekly(weekly(40)));
    assert.deepEqual(rankAt(updated, day(14)), updated);
});

test('boosts decay on independent daily schedules outside weekly weight', () => {
    const rank = initialRanking(20, day(0));
    rank.boosts.push({ amount: 100, start: day(0) });
    assert.deepEqual([0, 1, 2, 3, 4].map((n) => rankAt(rank, day(n)).score), [120, 115, 100.75, 80.56, 77.53]);
    rank.boosts.push({ amount: 300, start: day(4) });
    assert.equal(rankAt(rank, day(4)).score, 377.53);
    assert.equal(rankAt(rank, day(7)).base, 20);
});

test('repeat recommendation preserves the independently decaying base and boosts', () => {
    const rank = initialRanking(40, day(0));
    rank.boosts.push({ amount: 100, start: day(0) });
    const first = recommendationRank(rank, 3, day(0), 40);
    assert.equal(first.score, 130);
    const second = recommendationRank(first, 1, day(7), 2);
    assert.equal(second.base, 10);
    assert.deepEqual(recommendationRank(second, null, day(7), 2), rankAt(rank, day(7)));
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { terminationTime } from '../packages/hydrojudge/src/hosts/spot';

function mockMetadata(status: number, body = '') {
    return (async (url, init) => {
        if (String(url).endsWith('/api/token')) {
            assert.equal(init.method, 'PUT');
            return new Response('ephemeral-token');
        }
        assert.equal(new Headers(init.headers).get('X-aliyun-ecs-metadata-token'), 'ephemeral-token');
        assert.ok(String(url).endsWith('/instance/spot/termination-time'));
        return new Response(body, { status });
    }) as typeof fetch;
}

test('ECS interruption notice uses a UTC deadline and distinguishes failures from no notice', async () => {
    const date = '2027-01-01T00:00:00Z';
    assert.equal(await terminationTime(mockMetadata(404)), null);
    assert.equal(await terminationTime(mockMetadata(200, date)), Date.parse(date));
    await assert.rejects(terminationTime(mockMetadata(200, 'invalid')));
    await assert.rejects(terminationTime(mockMetadata(403)));
});

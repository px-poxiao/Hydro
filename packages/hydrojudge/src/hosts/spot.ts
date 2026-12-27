const base = 'http://100.100.100.200/latest';

// Only enabled by the ECS image. A 404 means no notice, not a failed request.
export async function terminationTime(request = fetch): Promise<number | null> {
    const token = await request(`${base}/api/token`, {
        method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(3000),
        headers: { 'X-aliyun-ecs-metadata-token-ttl-seconds': '60' },
    });
    if (!token.ok) throw new Error(`IMDS token HTTP ${token.status}`);
    const response = await request(`${base}/meta-data/instance/spot/termination-time`, {
        redirect: 'error', signal: AbortSignal.timeout(3000),
        headers: { 'X-aliyun-ecs-metadata-token': await token.text() },
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`IMDS termination HTTP ${response.status}`);
    const value = Date.parse((await response.text()).trim());
    if (!Number.isSafeInteger(value) || value <= 0) throw new Error('Invalid IMDS termination time');
    return value;
}

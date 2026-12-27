import assert from 'assert';
import { writeFileSync } from 'fs';
import autocannon from 'autocannon';
import {
    after, before, describe, it,
} from 'node:test';
import * as supertest from 'supertest';

const Root = {
    username: 'root',
    password: '123456',
    creditionals: null,
};

describe('App', () => {
    let agent;
    before(async () => {
        const init = Date.now();
        await new Promise((resolve) => {
            process.send = ((send) => (data) => {
                console.log('send', data);
                if (data === 'ready') {
                    agent = supertest.agent(require('hydrooj').httpServer);
                    resolve(null);
                }
                return send?.(data) || false;
            })(process.send);
        });
        console.log('Application inited in %d ms', Date.now() - init);
    }, { timeout: 30000 });

    const routes = ['/', '/p', '/contest', '/homework', '/user/1', '/training'];
    for (const route of routes) {
        // eslint-disable-next-line ts/no-loop-func
        it(`GET ${route}`, () => agent.get(route).expect(200));
    }

    it('API user', async () => {
        await agent.get('/api/user?args={"id":1}&projection=uname').expect({ uname: 'Hydro' });
        await agent.get('/api/user?args={"id":2}&projection=uname').expect(null);
    });

    it('Create User', async () => {
        const redirect = await agent.post('/register')
            .send({ mail: 'test@example.com' })
            .expect(302)
            .then((res) => res.headers.location);
        await agent.post(redirect)
            .send({ uname: Root.username, password: Root.password, verifyPassword: Root.password })
            .expect(302);
    });

    it('Login', async () => {
        const cookie = await agent.post('/login')
            .send({ uname: Root.username, password: Root.password })
            .expect(302)
            .then((res) => res.headers['set-cookie']);
        Root.creditionals = cookie;
    });

    it('API registered user', async () => {
        await agent.get('/api/user?args={"id":2}&projection=uname').expect({ uname: 'root' });
    });

    it('shares discussion numbers across boards and keeps ObjectId reply links', async () => {
        const create = async (board: string) => {
            const url = `/discuss/node/${encodeURIComponent(board)}`;
            const { body } = await agent.post(`${url}/create`).set('Accept', 'application/json')
                .send({ title: board, content: 'Hello' }).expect(200);
            const { body: list } = await agent.get(url).set('Accept', 'application/json').expect(200);
            assert.equal(list.ddocs[0].docId, body.did);
            return list.ddocs[0];
        };
        const first = await create('讨论版');
        const second = await create('主题讨论');
        assert.equal(first.serial, 1);
        assert.equal(second.serial, 2);
        const url = `/discuss/${first.docId}`;
        await agent.post(url).set('Accept', 'application/json').send({ operation: 'reply', content: 'Hi' }).expect(200);
        const { body } = await agent.get(url).set('Accept', 'application/json').expect(200);
        assert.equal(body.drdocs[0].content, 'Hi');
        assert(!('ip' in body.drdocs[0]));
    });

    it('renames users separately from privilege changes and rejects duplicate names', async () => {
        const { httpServer, UserModel, PRIV } = require('hydrooj');
        const admin = supertest.agent(httpServer);
        const credentials = { uname: 'siteadmin', password: 'test123456' };
        const { headers } = await admin.post('/register').send({ mail: 'admin@example.com' }).expect(302);
        await admin.post(headers.location).send({ ...credentials, verifyPassword: credentials.password }).expect(302);
        const operator = await UserModel.getByUname('system', credentials.uname);
        await UserModel.setPriv(operator._id, PRIV.PRIV_ALL);
        await admin.post('/login').send(credentials).expect(302);
        const rename = (client, uname: string) => client.post('/manage/userpriv/rename')
            .set('Host', 'localhost').set('Origin', 'http://localhost').set('Accept', 'application/json')
            .send({ uid: 2, uname });
        await rename(agent, 'denied').expect(403);
        const { body } = await admin.get('/manage/userpriv').set('Accept', 'application/json').expect(200);
        if (body.url === '/user/sudo') {
            await admin.post(body.url).set('Accept', 'application/json').send({ password: credentials.password }).expect(200);
        }
        const beforeRename = await UserModel.getById('system', 2);
        await rename(admin, 'SiteAdmin').expect(403);
        await rename(admin, 'updateduser').expect(200);
        const renamed = await UserModel.getById('system', 2);
        assert.equal(renamed.uname, 'updateduser');
        assert.equal(renamed.priv, beforeRename.priv);
    });

    it('restricts badge changes to super admins and updates public profiles immediately', async () => {
        const { httpServer } = require('hydrooj');
        const admin = supertest.agent(httpServer);
        const url = '/user/2/badge';
        const save = (client, label: string, color = '') => client.post(url)
            .set('Host', 'localhost').set('Origin', 'http://localhost').set('Accept', 'application/json')
            .type('form').send({ label, color });
        const profile = async () => (await agent.get('/user/2').set('Accept', 'application/json').expect(200)).body;
        assert.equal((await profile()).canEditBadge, false);
        await save(agent, '站长').expect(403);
        await admin.post('/login').send({ uname: 'siteadmin', password: 'test123456' }).expect(302);
        await admin.post(url).set('Accept', 'application/json').send({ label: 'test' }).expect(403);
        const { body } = await save(admin, 'Wonderful Answer', '#9333ea').expect(200);
        if (body.url === '/user/sudo') {
            await admin.post(body.url).set('Accept', 'application/json').send({ password: 'test123456' }).expect(200);
            await save(admin, 'Wonderful Answer', '#9333ea').expect(200);
        }
        assert.equal((await profile()).udoc.badge, 'Wonderful Answer#9333ea');
        const list = await admin.get('/manage/userpriv').set('Accept', 'application/json').expect(200);
        assert.equal(list.body.udocs.find((u) => u._id === 2).badge, 'Wonderful Answer#9333ea');
        assert.equal((await admin.get('/user/2').set('Accept', 'application/json').expect(200)).body.canEditBadge, true);
        await save(admin, '🚀'.repeat(21)).expect(403);
        await save(admin, 'bad#fff').expect(403);
        await save(admin, 'bad', '#fff;background:red').expect(403);
        await save(admin, '题解达人🚀').expect(200);
        assert.equal((await profile()).udoc.badge, '题解达人🚀');
        await save(admin, '').expect(200);
        assert.equal((await profile()).udoc.badge, '');
    });

    it('creates an IOI contest tomorrow with no problems and preserves subsequent edits', async () => {
        const { UserModel } = require('hydrooj');
        const moment = require('moment-timezone');
        const admin = supertest.agent(require('hydrooj').httpServer);
        await admin.post('/login').send({ uname: 'siteadmin', password: 'test123456' }).expect(302);
        const { timeZone } = await UserModel.getByUname('system', 'siteadmin');
        const get = async (path: string) => (await admin.get(path).set('Accept', 'application/json').expect(200)).body;
        const create = '/contest/create';
        const defaults = await get(create);
        assert.equal(defaults.initialRule, 'ioi');
        assert.equal(defaults.beginAtDate, moment().tz(timeZone).add(1, 'day').format('YYYY-MM-DD'));
        assert(defaults.initialContent.trim());
        const form = {
            operation: 'update', title: 'Test contest', rule: defaults.initialRule, content: defaults.initialContent,
            beginAtDate: defaults.beginAtDate, beginAtTime: defaults.beginAtTime, duration: '1.5', pids: '',
        };
        const { body } = await admin.post(create).type('form').send(form).set('Accept', 'application/json').expect(200);
        const path = `/contest/${body.tid}/edit`;
        const saved = await get(path);
        assert.deepEqual(saved.tdoc.pids, []);
        assert.equal(saved.duration, 1.5);
        assert.equal(saved.beginAtTime, form.beginAtTime);
        await admin.post(path).type('form').send({ ...form, rule: 'acm', content: 'custom', beginAtTime: '12:34' })
            .set('Accept', 'application/json').expect(200);
        const edited = await get(path);
        assert.equal(edited.initialRule, 'acm');
        assert.equal(edited.initialContent, 'custom');
        assert.equal(edited.beginAtTime, '12:34');
    });

    const results: Record<string, autocannon.Result> = {};
    if (process.env.BENCHMARK) {
        for (const route of routes) {
            it(`Performance test ${route}`, { timeout: 60000 }, async () => {
                const result = await autocannon({ url: `http://localhost:8888${route}` });
                assert(result.errors === 0, `test ${route} returns errors`);
                results[route] = result;
            });
        }
    }

    after(() => {
        if (process.env.BENCHMARK) {
            const metrics = Object.entries(results).map(([k, v]) => ({
                name: `Benchmark - ${k} - Req/sec`,
                unit: 'Req/sec',
                value: v.requests.average,
            }));
            writeFileSync('./benchmark.json', JSON.stringify(metrics, null, 2));
        }
        setTimeout(() => process.exit(0), 1000);
    });
});
